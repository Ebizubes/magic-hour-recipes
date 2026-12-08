from __future__ import annotations

import asyncio
import io
import json
import shutil
import zipfile
from pathlib import Path
from typing import Any

from fastapi import FastAPI, File, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sse_starlette.sse import EventSourceResponse

from . import runner, store
from .config import FILES_DIR, get_settings
from .models import InlineRunRequest, Recipe, RetryRequest, RunRequest
from .steps import REGISTRY
from .templates import TEMPLATES, get_template

settings = get_settings()
app = FastAPI(title="Recipes for Magic Hour", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_origin, "http://127.0.0.1:3000", "http://localhost:3000"],
    allow_methods=["*"],
    allow_headers=["*"],
)
app.mount("/files", StaticFiles(directory=FILES_DIR), name="files")


def _404(what: str) -> HTTPException:
    return HTTPException(status_code=404, detail=f"{what} not found")


def _validate(recipe: Recipe) -> None:
    ids = [s.id for s in recipe.steps]
    if len(ids) != len(set(ids)):
        raise HTTPException(422, "Step ids must be unique")
    for s in recipe.steps:
        if s.type not in REGISTRY:
            raise HTTPException(422, f"Unknown step type '{s.type}'")


def _run_response(run) -> dict[str, Any]:
    return {
        "id": run.id,
        "recipe_id": run.recipe_id,
        "status": run.status,
        "mode": run.mode,
        "events_url": f"{settings.public_url}/v1/runs/{run.id}/events",
        "poll_url": f"{settings.public_url}/v1/runs/{run.id}",
    }


@app.get("/v1/health")
def health() -> dict[str, Any]:
    return {"ok": True, "mode": settings.mode, "has_key": bool(settings.api_key)}


@app.get("/v1/step-types")
def step_types() -> list[dict[str, Any]]:
    return [cls.describe() for cls in REGISTRY.values()]


@app.get("/v1/templates")
def templates() -> list[Recipe]:
    return TEMPLATES


# ------------------------------------------------------------------ recipes


@app.get("/v1/recipes")
def list_recipes() -> list[Recipe]:
    return store.list_recipes()


@app.post("/v1/recipes")
def create_recipe(recipe: Recipe) -> Recipe:
    _validate(recipe)
    if not recipe.id or not recipe.id.startswith("rcp_"):
        recipe.id = runner.new_id("rcp")
    return store.save_recipe(recipe)


@app.get("/v1/recipes/{recipe_id}")
def get_recipe(recipe_id: str) -> Recipe:
    recipe = store.get_recipe(recipe_id) or get_template(recipe_id)
    if not recipe:
        raise _404("Recipe")
    return recipe


@app.put("/v1/recipes/{recipe_id}")
def update_recipe(recipe_id: str, recipe: Recipe) -> Recipe:
    _validate(recipe)
    existing = store.get_recipe(recipe_id)
    recipe.id = recipe_id
    recipe.created_at = existing.created_at if existing else None
    return store.save_recipe(recipe)


@app.delete("/v1/recipes/{recipe_id}")
def delete_recipe(recipe_id: str) -> dict[str, bool]:
    store.delete_recipe(recipe_id)
    return {"ok": True}


# ------------------------------------------------------------------ runs


@app.post("/v1/recipes/{recipe_id}/run")
async def run_recipe(recipe_id: str, body: RunRequest) -> dict[str, Any]:
    """The public entry point: one call replaces every async job in the recipe."""
    recipe = store.get_recipe(recipe_id) or get_template(recipe_id)
    if not recipe:
        raise _404("Recipe")
    unknown = set(body.inputs) - {i.key for i in recipe.inputs}
    if unknown:
        raise HTTPException(422, f"Unknown inputs: {', '.join(sorted(unknown))}")
    return _run_response(runner.start_run(recipe, body.inputs, body.use_cache))


@app.post("/v1/estimate")
async def estimate(body: InlineRunRequest) -> dict[str, Any]:
    """Credits each step will charge for this recipe and these inputs. Spends nothing."""
    _validate(body.recipe)
    return await runner.estimate_recipe(body.recipe, body.inputs)


@app.post("/v1/runs")
async def run_inline(body: InlineRunRequest) -> dict[str, Any]:
    """Run whatever is on the canvas right now, saved or not."""
    _validate(body.recipe)
    return _run_response(runner.start_run(body.recipe, body.inputs, body.use_cache))


@app.get("/v1/runs")
def list_runs(recipe_id: str | None = None) -> list[dict[str, Any]]:
    return [r.model_dump() for r in store.list_runs(recipe_id)]


@app.get("/v1/runs/{run_id}")
def get_run(run_id: str) -> dict[str, Any]:
    handle = runner.get_handle(run_id)
    run = handle.state if handle else store.get_run(run_id)
    if not run:
        raise _404("Run")
    final = run.steps[-1] if run.steps else None
    return {
        **run.model_dump(),
        "outputs": {k: v.model_dump() for k, v in final.outputs.items()} if final and run.status == "completed" else {},
    }


@app.post("/v1/runs/{run_id}/retry")
async def retry(run_id: str, body: RetryRequest) -> dict[str, Any]:
    try:
        return _run_response(runner.retry_run(run_id, body.from_step))
    except KeyError:
        raise _404("Run or step")
    except RuntimeError as exc:
        raise HTTPException(409, str(exc))


@app.get("/v1/runs/{run_id}/events")
async def events(run_id: str, request: Request, after: int = 0):
    handle = runner.get_handle(run_id)
    if not handle:
        raise _404("Run")

    async def stream():
        queue: asyncio.Queue = asyncio.Queue()
        handle.subscribers.add(queue)
        try:
            for event in list(handle.history):
                if event["seq"] > after:
                    yield {"event": event["type"], "id": str(event["seq"]), "data": json.dumps(event)}
            while True:
                if await request.is_disconnected():
                    break
                try:
                    event = await asyncio.wait_for(queue.get(), timeout=15)
                except asyncio.TimeoutError:
                    yield {"event": "ping", "data": "{}"}
                    continue
                if event["seq"] <= after:
                    continue
                yield {"event": event["type"], "id": str(event["seq"]), "data": json.dumps(event)}
                if event["type"] in {"run_completed", "run_failed"}:
                    break
        finally:
            handle.subscribers.discard(queue)

    return EventSourceResponse(stream())


def _final_outputs(run_id: str) -> dict[str, Path]:
    handle = runner.get_handle(run_id)
    run = handle.state if handle else store.get_run(run_id)
    if not run or not run.steps:
        raise _404("Run")
    files: dict[str, Path] = {}
    for key, art in run.steps[-1].outputs.items():
        path = Path(art.path) if art.path else settings.local_path(art.url)
        if path and path.exists():
            files[key] = path
    if not files:
        raise _404("Outputs")
    return files


def _filename(run_id: str, key: str, path: Path) -> str:
    return f"{run_id}-{key.replace(':', 'x')}{path.suffix}"


@app.get("/v1/runs/{run_id}/download/{key}")
def download_output(run_id: str, key: str) -> FileResponse:
    files = _final_outputs(run_id)
    if key not in files:
        raise _404("Output")
    return FileResponse(files[key], filename=_filename(run_id, key, files[key]))


@app.get("/v1/runs/{run_id}/download.zip")
def download_all(run_id: str) -> StreamingResponse:
    files = _final_outputs(run_id)
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_STORED) as z:
        for key, path in files.items():
            z.write(path, _filename(run_id, key, path))
    buf.seek(0)
    return StreamingResponse(
        buf, media_type="application/zip", headers={"Content-Disposition": f'attachment; filename="{run_id}.zip"'}
    )


# ------------------------------------------------------------------ uploads & voices


@app.post("/v1/uploads")
async def upload(file: UploadFile = File(...)) -> dict[str, str]:
    suffix = (file.filename or "upload").rsplit(".", 1)[-1].lower()
    if suffix not in {"png", "jpg", "jpeg", "webp", "mp4", "mov", "mp3", "wav"}:
        raise HTTPException(415, "Unsupported file type")
    dest = FILES_DIR / "uploads" / f"{runner.new_id('up')}.{suffix}"
    dest.parent.mkdir(parents=True, exist_ok=True)
    with dest.open("wb") as f:
        shutil.copyfileobj(file.file, f)
    return {"url": settings.file_url(dest), "path": str(dest)}


@app.get("/v1/voices")
async def voices() -> list[dict[str, str]]:
    if settings.mock_mode or not settings.api_key:
        return [{"id": f"cv-{i:04d}", "name": f"Catalog voice {i}"} for i in range(1, 9)]
    from magic_hour import AsyncClient

    res = await AsyncClient(token=settings.api_key).v1.voices.list(limit=50)
    items = getattr(res, "data", None) or getattr(res, "items", None) or []
    return [{"id": getattr(v, "id", ""), "name": getattr(v, "name", getattr(v, "id", ""))} for v in items]
