"""The one interface every step implements.

Adding a Magic Hour tool to Recipes is one file in this package: subclass
`Step`, describe its fields (the editor renders the settings form from them),
and implement `run()` for the live API and `mock()` for mock mode. The
registry picks it up automatically.
"""

from __future__ import annotations

import asyncio
import random
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Awaitable, Callable, ClassVar, Literal

from magic_hour import AsyncClient

from ..config import Settings
from ..models import Artifact

FieldKind = Literal["text", "textarea", "select", "number", "toggle", "multiselect"]


@dataclass
class Field:
    key: str
    label: str
    kind: FieldKind = "text"
    default: Any = None
    options: list[str] | None = None
    help: str | None = None
    # Fields that take an upstream artifact (e.g. "$steps.image.output").
    # They're drawn as edges on the canvas, not as form controls.
    is_input: bool = False

    def describe(self) -> dict[str, Any]:
        return {
            "key": self.key,
            "label": self.label,
            "kind": self.kind,
            "default": self.default,
            "options": self.options,
            "help": self.help,
            "is_input": self.is_input,
        }


@dataclass
class StepResult:
    output: Artifact | None = None
    outputs: dict[str, Artifact] = field(default_factory=dict)
    credits: int = 0
    project_id: str | None = None


ProgressFn = Callable[[float, str | None], Awaitable[None]]


@dataclass
class StepContext:
    run_id: str
    step_id: str
    workdir: Path
    settings: Settings
    progress: ProgressFn
    _client: AsyncClient | None = None

    @property
    def client(self) -> AsyncClient:
        if self._client is None:
            if not self.settings.api_key:
                raise RuntimeError("MAGIC_HOUR_API_KEY is not set. Add it to .env or set MOCK_MODE=true.")
            self._client = AsyncClient(token=self.settings.api_key, timeout=120)
        return self._client

    def sample(self, name: str, kind: Literal["image", "video"], **meta: Any) -> Artifact:
        """A bundled sample asset (frontend/public/samples) for mock mode."""
        poster = meta.pop("poster", None)
        return Artifact(
            kind=kind,
            url=f"/samples/{name}",
            path=str(self.settings.samples_dir / name),
            poster=f"/samples/{poster}" if poster else None,
            **meta,
        )


class Step:
    type: ClassVar[str]
    label: ClassVar[str]
    tool: ClassVar[str]  # the Magic Hour tool(s) this step drives, shown on the node
    description: ClassVar[str] = ""
    output_kind: ClassVar[Literal["image", "video", "videos"]] = "video"
    fields: ClassVar[list[Field]] = []

    # Mock mode tuning
    mock_seconds: ClassVar[tuple[float, float]] = (2.0, 5.0)
    mock_credits: ClassVar[int] = 0

    @classmethod
    def describe(cls) -> dict[str, Any]:
        return {
            "type": cls.type,
            "label": cls.label,
            "tool": cls.tool,
            "description": cls.description,
            "output_kind": cls.output_kind,
            "fields": [f.describe() for f in cls.fields],
        }

    @classmethod
    def defaults(cls) -> dict[str, Any]:
        return {f.key: f.default for f in cls.fields if f.default is not None}

    async def run(self, ctx: StepContext, params: dict[str, Any]) -> StepResult:
        raise NotImplementedError

    async def estimate(self, client: AsyncClient, params: dict[str, Any], seconds: float) -> int | None:
        """Credits this step will charge, from Magic Hour's free estimate API.

        `seconds` is the expected length of the video flowing into the step.
        Return None when the tool can't be priced ahead of time."""
        return 0

    async def mock(self, ctx: StepContext, params: dict[str, Any]) -> StepResult:
        raise NotImplementedError

    # Shared helper so every mock step "feels" like a queued, rendering job.
    async def simulate(self, ctx: StepContext, phases: list[str] | None = None) -> None:
        total = random.uniform(*self.mock_seconds)
        phases = phases or ["Queued", "Rendering", "Finalizing"]
        ticks = max(8, int(total / 0.25))
        for i in range(ticks):
            frac = (i + 1) / ticks
            phase = phases[min(len(phases) - 1, int(frac * len(phases) * 0.999))]
            await ctx.progress(min(frac, 0.99), phase)
            await asyncio.sleep(total / ticks)
