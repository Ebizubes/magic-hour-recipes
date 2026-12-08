from __future__ import annotations

from pathlib import Path
from typing import Any

from ..models import Artifact
from ._media import RATIOS, export_ratio, poster
from ._mh import download
from .base import Field, Step, StepContext, StepResult

LABELS = {"9:16": "TikTok / Reels", "1:1": "Feed", "16:9": "YouTube"}


def slug(ratio: str) -> str:
    return ratio.replace(":", "x")


class ExportStep(Step):
    type = "video.export"
    label = "Export"
    tool = "ffmpeg · local"
    description = "Reframe the final video for every placement: 9:16, 1:1 and 16:9 with a blurred fill, no face crop."
    output_kind = "videos"
    fields = [
        Field("video", "Video", is_input=True),
        Field("formats", "Formats", "multiselect", default=["9:16", "1:1", "16:9"], options=list(RATIOS)),
    ]
    mock_seconds = (2.0, 3.0)
    mock_credits = 0

    async def run(self, ctx: StepContext, p: dict[str, Any]) -> StepResult:
        video: Artifact = p["video"]
        src = Path(video.path) if video.path else None
        if not src or not src.exists():
            await ctx.progress(0.05, "Fetching")
            src = await download(video.remote_url or video.url, ctx.workdir / "source.mp4")

        formats = [f for f in (p.get("formats") or list(RATIOS)) if f in RATIOS]
        outputs: dict[str, Artifact] = {}
        for i, ratio in enumerate(formats):
            await ctx.progress((i + 0.2) / len(formats), f"Render {ratio}")
            dest = ctx.workdir / f"export-{slug(ratio)}.mp4"
            await export_ratio(src, dest, ratio)
            thumb = await poster(dest, ctx.workdir / f"export-{slug(ratio)}.jpg", at=1.2)
            w, h = RATIOS[ratio]
            outputs[ratio] = Artifact(
                kind="video", url=ctx.settings.file_url(dest), path=str(dest),
                width=w, height=h, duration=video.duration, label=LABELS[ratio],
                poster=ctx.settings.file_url(thumb),
            )
        return StepResult(output=next(iter(outputs.values())), outputs=outputs)

    async def mock(self, ctx: StepContext, p: dict[str, Any]) -> StepResult:
        formats = [f for f in (p.get("formats") or list(RATIOS)) if f in RATIOS]
        await self.simulate(ctx, [f"Render {r}" for r in formats])
        outputs = {
            r: ctx.sample(f"export-{slug(r)}.mp4", "video", poster=f"export-{slug(r)}.jpg",
                          width=RATIOS[r][0], height=RATIOS[r][1], duration=6.0, label=LABELS[r])
            for r in formats
        }
        return StepResult(output=next(iter(outputs.values())), outputs=outputs)
