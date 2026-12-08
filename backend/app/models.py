"""Recipe schema.

A recipe is an ordered list of steps. Each step has a `type` (a registered step
class), `params`, and may reference earlier outputs or run inputs with string
references:

    "$inputs.script"          -> the value of the run input `script`
    "$steps.image.output"     -> the primary artifact produced by step `image`
    "$steps.export.outputs.9:16" -> a named artifact of step `export`
"""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field


class RecipeInput(BaseModel):
    key: str
    label: str
    kind: Literal["text", "textarea", "image"] = "text"
    default: str = ""
    help: str | None = None


class RecipeStep(BaseModel):
    id: str
    type: str
    label: str | None = None
    params: dict[str, Any] = Field(default_factory=dict)
    position: dict[str, float] | None = None  # canvas position, UI only


class Recipe(BaseModel):
    id: str | None = None
    name: str = "Untitled recipe"
    description: str = ""
    template: str | None = None
    inputs: list[RecipeInput] = Field(default_factory=list)
    steps: list[RecipeStep] = Field(default_factory=list)
    created_at: float | None = None
    updated_at: float | None = None


class Artifact(BaseModel):
    kind: Literal["image", "video", "audio"]
    url: str  # what the browser loads
    path: str | None = None  # local file, when we have one
    remote_url: str | None = None  # Magic Hour download URL, reusable as next-step input
    width: int | None = None
    height: int | None = None
    duration: float | None = None
    label: str | None = None
    poster: str | None = None


class StepState(BaseModel):
    id: str
    type: str
    status: Literal["pending", "running", "completed", "failed", "skipped"] = "pending"
    progress: float = 0.0
    message: str | None = None
    started_at: float | None = None
    finished_at: float | None = None
    credits: int = 0
    cached: bool = False
    output: Artifact | None = None
    outputs: dict[str, Artifact] = Field(default_factory=dict)
    error: str | None = None
    project_id: str | None = None


class RunState(BaseModel):
    id: str
    recipe_id: str | None
    recipe: Recipe
    inputs: dict[str, str]
    mode: Literal["mock", "live"]
    status: Literal["queued", "running", "completed", "failed"] = "queued"
    steps: list[StepState]
    credits: int = 0
    created_at: float
    finished_at: float | None = None
    error: str | None = None


class RunRequest(BaseModel):
    inputs: dict[str, str] = Field(default_factory=dict)
    use_cache: bool = True


class InlineRunRequest(RunRequest):
    recipe: Recipe


class RetryRequest(BaseModel):
    from_step: str
