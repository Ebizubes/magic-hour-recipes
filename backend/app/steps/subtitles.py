from __future__ import annotations

from pathlib import Path
from typing import Any

from ..models import Artifact
from ._media import poster, probe
from ._mh import asset_ref, download, save_download, wait_for_project
from .base import Field, Step, StepContext, StepResult


async def video_duration(ctx: StepContext, video: Artifact) -> float:
    if video.duration:
        return float(video.duration)
    path = Path(video.path) if video.path else None
    if not path or not path.exists():
        path = await download(video.remote_url or video.url, ctx.workdir / "source.mp4")
    return float((await probe(path)).get("duration") or 5.0)


class SubtitlesStep(Step):
    type = "video.subtitles"
    label = "Subtitles"
    tool = "Auto Subtitle Generator"
    description = "Transcribe the speech and burn in styled captions."
    output_kind = "video"
    fields = [
        Field("video", "Video", is_input=True),
        Field("template", "Style", "select", default="karaoke",
              options=["karaoke", "highlight", "cinematic", "minimalist"]),
    ]
    mock_seconds = (3.0, 4.0)
    mock_credits = 30

    async def run(self, ctx: StepContext, p: dict[str, Any]) -> StepResult:
        video: Artifact = p["video"]
        duration = await video_duration(ctx, video)
        ref = await asset_ref(ctx, video)
        await ctx.progress(0.05, "Submitting")
        created = await ctx.client.v1.auto_subtitle_generator.create(
            assets={"video_file_path": ref},
            start_seconds=0.0,
            end_seconds=round(duration, 2),
            style={"template": p.get("template") or "karaoke"},
            name=f"recipes/{ctx.run_id}/{ctx.step_id}",
        )
        done = await wait_for_project(ctx, "video", created.id, expected_seconds=45)
        art = await save_download(ctx, done.downloads[0].url, "subtitled", "video", ".mp4")
        art.width, art.height, art.duration = video.width, video.height, duration
        art.poster = ctx.settings.file_url(await poster(Path(art.path), ctx.workdir / "subtitled.jpg", at=1.2))
        return StepResult(output=art, credits=done.credits_charged or created.credits_charged, project_id=created.id)

    async def estimate(self, client, p, seconds):
        res = await client.v1.estimate.video.list(tool="auto-subtitle-generator", end_seconds=seconds)
        return res.estimated_credits

    async def mock(self, ctx: StepContext, p: dict[str, Any]) -> StepResult:
        await self.simulate(ctx, ["Queued", "Transcribing", "Captioning"])
        art = ctx.sample("subtitled.mp4", "video", poster="subtitled.jpg", width=720, height=1280, duration=6.0)
        return StepResult(output=art, credits=self.mock_credits)
