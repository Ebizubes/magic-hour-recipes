from __future__ import annotations

from typing import Any

from ..models import Artifact
from ._mh import save_download, wait_for_project
from .base import Field, Step, StepContext, StepResult


class ImageStep(Step):
    type = "image.generate"
    label = "Image"
    tool = "AI Image Generator"
    description = "Generate a spokesperson or product image from a prompt, or start from an uploaded image."
    output_kind = "image"
    fields = [
        Field("prompt", "Prompt", "textarea",
              default="Studio portrait of a friendly creator holding a matte amber skincare bottle, soft window light, 35mm, shallow depth of field"),
        Field("image_url", "Upload instead", "text", default="",
              help="Optional. A URL or uploaded file. When set, generation is skipped."),
        Field("model", "Model", "select", default="flux-schnell",
              options=["default", "flux-schnell", "z-image-turbo", "seedream-v4", "nano-banana"]),
        Field("aspect_ratio", "Aspect ratio", "select", default="9:16", options=["9:16", "1:1", "16:9"]),
        Field("resolution", "Resolution", "select", default="640px", options=["640px", "1k", "2k"]),
        Field("style_tool", "Style", "select", default="ai-photo-generator",
              options=["ai-photo-generator", "general", "ai-face-generator", "ai-fashion-generator"]),
    ]
    mock_seconds = (2.5, 3.5)
    mock_credits = 10

    async def run(self, ctx: StepContext, p: dict[str, Any]) -> StepResult:
        if p.get("image_url"):
            await ctx.progress(1.0, "Uploaded")
            url = p["image_url"]
            art = Artifact(kind="image", url=url)
            if local := ctx.settings.local_path(url):
                art.path = str(local)
            elif url.startswith("http"):
                art.remote_url = url
            return StepResult(output=art)

        await ctx.progress(0.03, "Submitting")
        created = await ctx.client.v1.ai_image_generator.create(
            image_count=1,
            style={"prompt": p["prompt"], "tool": p.get("style_tool") or "general"},
            aspect_ratio=p.get("aspect_ratio") or "9:16",
            model=p.get("model") or "default",
            resolution=p.get("resolution") or "640px",
            name=f"recipes/{ctx.run_id}/{ctx.step_id}",
        )
        done = await wait_for_project(ctx, "image", created.id, expected_seconds=15)
        art = await save_download(ctx, done.downloads[0].url, "image", "image", ".png")
        return StepResult(output=art, credits=done.credits_charged or created.credits_charged, project_id=created.id)

    async def estimate(self, client, p, seconds):
        if p.get("image_url"):
            return 0
        res = await client.v1.estimate.image.list(
            tool="ai-image-generator", image_count=1,
            model=p.get("model") or "default", resolution=p.get("resolution") or "640px",
        )
        return res.estimated_credits

    async def mock(self, ctx: StepContext, p: dict[str, Any]) -> StepResult:
        if p.get("image_url"):
            await ctx.progress(1.0, "Uploaded")
            return StepResult(output=Artifact(kind="image", url=p["image_url"]))
        await self.simulate(ctx, ["Queued", "Generating", "Upscaling"])
        return StepResult(output=ctx.sample("image.jpg", "image", width=720, height=1280), credits=self.mock_credits)
