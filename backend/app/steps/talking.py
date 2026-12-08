from __future__ import annotations

from pathlib import Path
from typing import Any

from ._media import poster, probe
from ._mh import asset_ref, save_download, wait_for_project
from .base import Field, Step, StepContext, StepResult


class TalkingVideoStep(Step):
    type = "video.talking"
    label = "Talking video"
    tool = "AI UGC Ad · Talking Photo"
    description = "Make the image speak the script. UGC Ad synthesizes the voice in one job; Talking Photo chains AI Voice Generator into AI Talking Photo."
    output_kind = "video"
    fields = [
        Field("image", "Image", is_input=True),
        Field("script", "Script", "textarea",
              default="Okay, I was skeptical. But three days in, my skin actually feels different. This is the one."),
        Field("engine", "Engine", "select", default="ugc-ad", options=["ugc-ad", "talking-photo"],
              help="ugc-ad: image + script in one job. talking-photo: voice generator, then talking photo."),
        Field("model", "Model", "select", default="ltx-2.5", options=["ltx-2.5", "kling-3.0", "veo3.1"],
              help="UGC Ad engine only."),
        Field("voice", "Voice", "text", default="cv-0001",
              help="Talking Photo engine only. A catalog voice id from GET /v1/voices, e.g. cv-0001."),
        Field("duration", "Duration (s)", "number", default=5),
        Field("resolution", "Resolution", "select", default="480p", options=["480p", "720p"]),
    ]
    mock_seconds = (4.5, 6.0)
    mock_credits = 150

    async def run(self, ctx: StepContext, p: dict[str, Any]) -> StepResult:
        image = await asset_ref(ctx, p["image"])
        duration = float(p.get("duration") or 5)
        credits = 0

        if p.get("engine") == "talking-photo":
            if not p.get("voice"):
                raise ValueError("Talking Photo engine needs a voice. Pick one from GET /v1/voices.")
            await ctx.progress(0.04, "Voicing")
            voice = await ctx.client.v1.ai_voice_generator.create(
                style={"prompt": p["script"], "voice_name": p["voice"]},
                name=f"recipes/{ctx.run_id}/{ctx.step_id}/voice",
            )
            audio_done = await wait_for_project(ctx, "audio", voice.id, expected_seconds=10)
            credits += audio_done.credits_charged or voice.credits_charged
            audio = await save_download(ctx, audio_done.downloads[0].url, "voice", "audio", ".mp3")
            audio_len = (await probe(Path(audio.path))).get("duration") or duration
            created = await ctx.client.v1.ai_talking_photo.create(
                assets={"image_file_path": image, "audio_file_path": audio.remote_url},
                start_seconds=0.0,
                end_seconds=round(min(audio_len, 60.0), 2),
                resolution=p.get("resolution") or "480p",
                style={"generation_mode": "realistic"},
                name=f"recipes/{ctx.run_id}/{ctx.step_id}",
            )
        else:
            await ctx.progress(0.04, "Submitting")
            created = await ctx.client.v1.ai_ugc_ad.create(
                assets={"image_file_path": image},
                script=p["script"],
                end_seconds=duration,
                model=p.get("model") or "ltx-2.5",
                resolution=p.get("resolution") or "480p",
            )

        done = await wait_for_project(ctx, "video", created.id, expected_seconds=90)
        art = await save_download(ctx, done.downloads[0].url, "talking", "video", ".mp4")
        meta = await probe(Path(art.path))
        art.width, art.height, art.duration = meta.get("width"), meta.get("height"), meta.get("duration")
        thumb = await poster(Path(art.path), ctx.workdir / "talking.jpg")
        art.poster = ctx.settings.file_url(thumb)
        credits += done.credits_charged or created.credits_charged
        return StepResult(output=art, credits=credits, project_id=created.id)

    async def estimate(self, client, p, seconds):
        if p.get("engine") == "talking-photo":
            # The estimate API doesn't price AI Talking Photo, so this step is reported as unknown.
            return None
        res = await client.v1.estimate.video.list(
            tool="ai-ugc-ad", end_seconds=float(p.get("duration") or 5),
            model=p.get("model") or "ltx-2.5", resolution=p.get("resolution") or "480p",
        )
        return res.estimated_credits

    async def mock(self, ctx: StepContext, p: dict[str, Any]) -> StepResult:
        phases = ["Queued", "Voicing", "Animating", "Encoding"]
        await self.simulate(ctx, phases)
        art = ctx.sample("talking.mp4", "video", poster="talking.jpg", width=720, height=1280, duration=6.0)
        return StepResult(output=art, credits=self.mock_credits)
