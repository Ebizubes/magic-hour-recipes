"""Executes a recipe step by step and streams events.

Events: run_started, step_started, step_progress, step_completed, step_failed,
run_completed, run_failed. Each is appended to the run's history so a client
that connects late (or reconnects after a retry) can replay from any point.
"""

from __future__ import annotations

import asyncio
import hashlib
import json
import time
import traceback
import uuid
from dataclasses import dataclass, field
from typing import Any

from . import store
from .config import FILES_DIR, get_settings
from .models import Artifact, Recipe, RunState, StepState
from .steps import get_step
from .steps.base import StepContext


def new_id(prefix: str) -> str:
    return f"{prefix}_{uuid.uuid4().hex[:12]}"


# ---------------------------------------------------------------- references


class ReferenceError_(ValueError):
    pass


def resolve(value: Any, inputs: dict[str, str], steps: dict[str, StepState]) -> Any:
    """Resolve `$inputs.key`, `$steps.id.output` and `$steps.id.outputs.name`."""
    if isinstance(value, dict):
        return {k: resolve(v, inputs, steps) for k, v in value.items()}
    if isinstance(value, list):
        return [resolve(v, inputs, steps) for v in value]
    if not isinstance(value, str) or not value.startswith("$"):
        return value
    parts = value[1:].split(".", 3)
    if parts[0] == "inputs" and len(parts) == 2:
        if parts[1] not in inputs:
            raise ReferenceError_(f"Missing run input '{parts[1]}'")
        return inputs[parts[1]]
    if parts[0] == "steps" and len(parts) >= 3:
        state = steps.get(parts[1])
        if state is None or state.status != "completed":
            raise ReferenceError_(f"Step '{parts[1]}' has no output yet")
        if parts[2] == "output":
            return state.output
        if parts[2] == "outputs" and len(parts) == 4:
            return state.outputs[parts[3]]
    raise ReferenceError_(f"Bad reference {value!r}")


def lineage_keys(recipe: Recipe, inputs: dict[str, str], mode: str) -> dict[str, str]:
    """A cache key per step derived from its type, params, the run inputs it reads
    and the keys of the steps it consumes. A step is reusable only when its whole
    upstream lineage is unchanged, independent of what URLs the outputs landed at."""
    keys: dict[str, str] = {}

    def sub(value: Any) -> Any:
        if isinstance(value, dict):
            return {k: sub(v) for k, v in sorted(value.items())}
        if isinstance(value, list):
            return [sub(v) for v in value]
        if isinstance(value, str) and value.startswith("$inputs."):
            return {"input": inputs.get(value.split(".", 1)[1])}
        if isinstance(value, str) and value.startswith("$steps."):
            return {"step": keys.get(value.split(".")[1])}
        return value

    for spec in recipe.steps:
        step = get_step(spec.type)
        params = {**step.defaults(), **spec.params}
        blob = json.dumps({"t": spec.type, "m": mode, "p": sub(params)}, sort_keys=True, default=str)
        keys[spec.id] = hashlib.sha256(blob.encode()).hexdigest()
    return keys


# ---------------------------------------------------------------- estimates


async def estimate_recipe(recipe: Recipe, inputs: dict[str, str]) -> dict[str, Any]:
    """Per-step credit estimate. Live mode asks Magic Hour (free, spends nothing)."""
    settings = get_settings()
    merged = {i.key: i.default for i in recipe.inputs} | {k: v for k, v in inputs.items() if v is not None}
    steps: dict[str, int | None] = {}
    seconds = 5.0
    client = None
    if not settings.mock_mode and settings.api_key:
        from magic_hour import AsyncClient

        client = AsyncClient(token=settings.api_key)
    for spec in recipe.steps:
        step = get_step(spec.type)
        params = {**step.defaults(), **spec.params}
        params = {k: (merged.get(v[8:]) if isinstance(v, str) and v.startswith("$inputs.") else v) for k, v in params.items()}
        if spec.type == "video.talking":
            seconds = float(params.get("duration") or seconds)
        if client is None:
            steps[spec.id] = 0 if params.get("image_url") else step.mock_credits
            continue
        try:
            steps[spec.id] = await step.estimate(client, params, seconds)
        except Exception:  # noqa: BLE001 - an estimate must never block a run
            steps[spec.id] = None
    known = [v for v in steps.values() if v is not None]
    return {"mode": settings.mode, "steps": steps, "total": sum(known), "partial": len(known) < len(steps)}


# ---------------------------------------------------------------- run handles


@dataclass
class RunHandle:
    state: RunState
    history: list[dict[str, Any]] = field(default_factory=list)
    subscribers: set[asyncio.Queue] = field(default_factory=set)
    task: asyncio.Task | None = None
    use_cache: bool = True

    def emit(self, type_: str, step_id: str | None = None, **data: Any) -> None:
        event = {
            "seq": len(self.history) + 1,
            "type": type_,
            "ts": time.time(),
            "run_id": self.state.id,
            "step_id": step_id,
            "data": data,
        }
        self.history.append(event)
        for q in list(self.subscribers):
            q.put_nowait(event)

    @property
    def finished(self) -> bool:
        return self.state.status in {"completed", "failed"} and (self.task is None or self.task.done())


RUNS: dict[str, RunHandle] = {}
_MOCK_FAILED: set[str] = set()  # MOCK_FAIL_STEP fires once per server start


def get_handle(run_id: str) -> RunHandle | None:
    return RUNS.get(run_id)


def start_run(recipe: Recipe, inputs: dict[str, str], use_cache: bool = True) -> RunState:
    settings = get_settings()
    merged = {i.key: i.default for i in recipe.inputs}
    merged.update({k: v for k, v in inputs.items() if v is not None})
    run = RunState(
        id=new_id("run"),
        recipe_id=recipe.id,
        recipe=recipe,
        inputs=merged,
        mode=settings.mode,
        steps=[StepState(id=s.id, type=s.type) for s in recipe.steps],
        created_at=time.time(),
    )
    handle = RunHandle(state=run, use_cache=use_cache)
    RUNS[run.id] = handle
    store.save_run(run)
    handle.task = asyncio.create_task(_execute(handle, 0))
    return run


def retry_run(run_id: str, from_step: str) -> RunState:
    handle = RUNS.get(run_id)
    if handle is None:
        raise KeyError(run_id)
    if handle.task and not handle.task.done():
        raise RuntimeError("Run is still in progress")
    run = handle.state
    index = next((i for i, s in enumerate(run.steps) if s.id == from_step), None)
    if index is None:
        raise KeyError(from_step)
    for s in run.steps[index:]:
        s.status, s.progress, s.message, s.error = "pending", 0.0, None, None
        s.started_at = s.finished_at = None
        s.output, s.outputs, s.credits, s.cached = None, {}, 0, False
    run.status, run.error, run.finished_at = "queued", None, None
    run.credits = sum(s.credits for s in run.steps)
    handle.task = asyncio.create_task(_execute(handle, index, retry=True))
    return run


async def _execute(handle: RunHandle, start: int, retry: bool = False) -> None:
    run = handle.state
    settings = get_settings()
    run.status = "running"
    handle.emit(
        "run_started",
        mode=run.mode,
        recipe=run.recipe.name,
        steps=[s.id for s in run.steps],
        from_step=run.steps[start].id if run.steps else None,
        retry=retry,
    )
    states = {s.id: s for s in run.steps}
    keys = lineage_keys(run.recipe, run.inputs, run.mode)

    for index in range(start, len(run.recipe.steps)):
        spec = run.recipe.steps[index]
        state = states[spec.id]
        step = get_step(spec.type)
        state.status, state.started_at, state.progress = "running", time.time(), 0.0
        handle.emit("step_started", spec.id, index=index, type=spec.type, tool=step.tool)

        try:
            params = resolve({**step.defaults(), **spec.params}, run.inputs, states)
            key = keys[spec.id]
            cached = store.cache_get(key) if handle.use_cache else None

            if cached:
                await asyncio.sleep(0.35)  # let the UI show the hand-off
                state.output = Artifact.model_validate(cached["output"]) if cached.get("output") else None
                state.outputs = {k: Artifact.model_validate(v) for k, v in cached.get("outputs", {}).items()}
                state.cached, state.credits = True, 0
            else:
                last = {"t": 0.0}

                async def progress(frac: float, message: str | None = None, _s=state) -> None:
                    _s.progress, _s.message = max(_s.progress, min(frac, 1.0)), message or _s.message
                    now = time.monotonic()
                    if now - last["t"] >= 0.2 or frac >= 1.0:
                        last["t"] = now
                        handle.emit("step_progress", _s.id, progress=round(_s.progress, 3), message=_s.message)

                workdir = FILES_DIR / "runs" / run.id / spec.id
                workdir.mkdir(parents=True, exist_ok=True)
                ctx = StepContext(run.id, spec.id, workdir, settings, progress)
                if run.mode == "mock":
                    result = await step.mock(ctx, params)
                    if settings.mock_fail_step == spec.id and spec.id not in _MOCK_FAILED:
                        _MOCK_FAILED.add(spec.id)
                        raise RuntimeError("Magic Hour project failed: no speech detected in the first 2s of audio (mock failure)")
                else:
                    result = await step.run(ctx, params)
                state.output, state.outputs = result.output, result.outputs
                state.credits, state.project_id = result.credits, result.project_id
                store.cache_put(key, {
                    "output": result.output.model_dump() if result.output else None,
                    "outputs": {k: v.model_dump() for k, v in result.outputs.items()},
                })
        except Exception as exc:  # noqa: BLE001 - every failure is reported on the node
            traceback.print_exc()
            state.status, state.error, state.finished_at = "failed", _clean_error(exc), time.time()
            run.status, run.error, run.finished_at = "failed", state.error, time.time()
            handle.emit("step_failed", spec.id, error=state.error, elapsed=state.finished_at - state.started_at)
            handle.emit("run_failed", failed_step=spec.id, error=state.error, credits=run.credits)
            store.save_run(run)
            return

        state.status, state.progress, state.finished_at = "completed", 1.0, time.time()
        run.credits += state.credits
        handle.emit(
            "step_completed",
            spec.id,
            output=state.output.model_dump() if state.output else None,
            outputs={k: v.model_dump() for k, v in state.outputs.items()},
            credits=state.credits,
            total_credits=run.credits,
            cached=state.cached,
            elapsed=state.finished_at - state.started_at,
        )
        store.save_run(run)

    run.status, run.finished_at = "completed", time.time()
    last = run.steps[-1] if run.steps else None
    handle.emit(
        "run_completed",
        credits=run.credits,
        elapsed=run.finished_at - run.created_at,
        outputs={k: v.model_dump() for k, v in (last.outputs if last else {}).items()},
    )
    store.save_run(run)


def _clean_error(exc: Exception) -> str:
    body = getattr(exc, "body", None)
    if isinstance(body, dict) and body.get("message"):
        return str(body["message"])
    msg = str(exc).strip() or exc.__class__.__name__
    return msg[:400]
