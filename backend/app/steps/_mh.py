"""Thin helpers around the Magic Hour SDK shared by live steps.

We call `create()` and poll the project ourselves (instead of `generate()`) so
each poll can stream a progress event to the UI.
"""

from __future__ import annotations

import asyncio
import time
from pathlib import Path
from typing import Any, Literal
from urllib.parse import urlparse

import httpx

from ..models import Artifact
from .base import StepContext

ProjectKind = Literal["video", "image", "audio"]

POLL_SECONDS = 2.5
TIMEOUT_SECONDS = 20 * 60


async def asset_ref(ctx: StepContext, artifact: Artifact | str) -> str:
    """Return something Magic Hour accepts as an asset path.

    Magic Hour download URLs from an earlier step are passed straight through
    (no re-upload). Local files are uploaded to Magic Hour storage first.
    """
    if isinstance(artifact, str):
        return await ctx.client.v1.files.upload_file(file=artifact)
    if artifact.remote_url:
        return artifact.remote_url
    if artifact.path and Path(artifact.path).exists():
        await ctx.progress(0.02, "Uploading")
        return await ctx.client.v1.files.upload_file(file=artifact.path)
    host = urlparse(artifact.url).hostname or ""
    if artifact.url.startswith("http") and host not in {"localhost", "127.0.0.1"}:
        return artifact.url
    raise ValueError(f"Can't resolve asset {artifact.url!r} for upload")


async def wait_for_project(
    ctx: StepContext,
    kind: ProjectKind,
    project_id: str,
    expected_seconds: float = 60,
) -> Any:
    """Poll a project until it finishes, emitting progress as we go."""
    getter = {
        "video": ctx.client.v1.video_projects.get,
        "image": ctx.client.v1.image_projects.get,
        "audio": ctx.client.v1.audio_projects.get,
    }[kind]
    start = time.monotonic()
    while True:
        res = await getter(id=project_id)
        status = res.status
        if status == "complete":
            return res
        if status in {"error", "canceled"}:
            err = getattr(res, "error", None)
            msg = getattr(err, "message", None) or str(err or status)
            raise RuntimeError(f"Magic Hour project {project_id} {status}: {msg}")
        elapsed = time.monotonic() - start
        if elapsed > TIMEOUT_SECONDS:
            raise TimeoutError(f"Magic Hour project {project_id} timed out after {int(elapsed)}s")
        # The API reports status but not percent; estimate it from the expected duration
        # with an asymptotic curve so it never claims 100% early.
        frac = 0.05 + 0.9 * (1 - pow(2.718, -elapsed / max(expected_seconds, 1)))
        await ctx.progress(frac, "Queued" if status in {"queued", "draft"} else "Rendering")
        await asyncio.sleep(POLL_SECONDS)


async def download(url: str, dest: Path) -> Path:
    dest.parent.mkdir(parents=True, exist_ok=True)
    async with httpx.AsyncClient(timeout=None, follow_redirects=True) as http:
        async with http.stream("GET", url) as r:
            r.raise_for_status()
            with dest.open("wb") as f:
                async for chunk in r.aiter_bytes():
                    f.write(chunk)
    return dest


def ext_from_url(url: str, fallback: str) -> str:
    suffix = Path(urlparse(url).path).suffix
    return suffix if suffix else fallback


async def save_download(
    ctx: StepContext, url: str, name: str, kind: Literal["image", "video", "audio"], fallback_ext: str
) -> Artifact:
    dest = ctx.workdir / f"{name}{ext_from_url(url, fallback_ext)}"
    await download(url, dest)
    return Artifact(kind=kind, url=ctx.settings.file_url(dest), path=str(dest), remote_url=url)
