from __future__ import annotations

from pathlib import Path
from typing import Any

from ..models import Artifact
from ._media import poster
from ._mh import asset_ref, save_download, wait_for_project
from .base import Field, Step, StepContext, StepResult
from .subtitles import video_duration


class TranslateStep(Step):
    type = "video.translate"
    label = "Dub"
    tool = "AI Video Translator"
    description = "Dub the speech into another language, keeping the speaker's voice and syncing lips."
    output_kind = "video"
    fields = [
        Field("video", "Video", is_input=True),
        Field("target_language", "Language", "select", default="Spanish",
              options=["Spanish", "French", "German", "Portuguese", "Japanese", "Hindi", "Arabic", "Korean"]),
        Field("resolution", "Resolution", "select", default="480p", options=["480p", "720p"]),
    ]
    mock_seconds = (4.0, 5.5)
    mock_credits = 90

    async def run(self, ctx: StepContext, p: dict[str, Any]) -> StepResult:
        video: Artifact = p["video"]
        duration = min(await video_duration(ctx, video), 30.0)
        ref = await asset_ref(ctx, video)
        await ctx.progress(0.05, "Submitting")
        created = await ctx.client.v1.ai_video_translator.create(
            assets={"video_file_path": ref},
            start_seconds=0.0,
            end_seconds=round(max(duration, 1.0), 2),
            target_language=p.get("target_language") or "Spanish",
            resolution=p.get("resolution") or "480p",
            name=f"recipes/{ctx.run_id}/{ctx.step_id}",
        )
        done = await wait_for_project(ctx, "video", created.id, expected_seconds=120)
        art = await save_download(ctx, done.downloads[0].url, "dubbed", "video", ".mp4")
        art.width, art.height, art.duration = video.width, video.height, duration
        art.poster = ctx.settings.file_url(await poster(Path(art.path), ctx.workdir / "dubbed.jpg"))
        return StepResult(output=art, credits=done.credits_charged or created.credits_charged, project_id=created.id)

    async def estimate(self, client, p, seconds):
        res = await client.v1.estimate.video.list(
            tool="ai-video-translator", end_seconds=min(seconds, 30.0), resolution=p.get("resolution") or "480p"
        )
        return res.estimated_credits

    async def mock(self, ctx: StepContext, p: dict[str, Any]) -> StepResult:
        await self.simulate(ctx, ["Queued", "Translating", "Voice clone", "Lip sync"])
        art = ctx.sample("talking.mp4", "video", poster="talking.jpg", width=720, height=1280, duration=6.0)
        return StepResult(output=art, credits=self.mock_credits)
