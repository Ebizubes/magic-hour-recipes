"""Local media helpers (ffmpeg via the static binary bundled by imageio-ffmpeg)."""

from __future__ import annotations

import asyncio
import json
import re
from pathlib import Path

import imageio_ffmpeg

FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()


async def run_ffmpeg(*args: str) -> str:
    proc = await asyncio.create_subprocess_exec(
        FFMPEG, "-hide_banner", "-y", *args,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
    )
    _, err = await proc.communicate()
    text = err.decode(errors="replace")
    if proc.returncode != 0:
        tail = "\n".join(text.strip().splitlines()[-6:])
        raise RuntimeError(f"ffmpeg failed: {tail}")
    return text


async def probe(path: Path) -> dict:
    """Width, height, duration, has_audio — parsed from ffmpeg's stderr (no ffprobe needed)."""
    proc = await asyncio.create_subprocess_exec(
        FFMPEG, "-hide_banner", "-i", str(path),
        stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE,
    )
    _, err = await proc.communicate()
    text = err.decode(errors="replace")
    info: dict = {"has_audio": "Audio:" in text}
    if m := re.search(r"Duration: (\d+):(\d+):(\d+\.\d+)", text):
        h, mi, s = m.groups()
        info["duration"] = int(h) * 3600 + int(mi) * 60 + float(s)
    if m := re.search(r"Video:.*?(\d{2,5})x(\d{2,5})", text):
        info["width"], info["height"] = int(m.group(1)), int(m.group(2))
    return info


async def poster(video: Path, dest: Path, at: float = 0.6) -> Path:
    await run_ffmpeg("-ss", str(at), "-i", str(video), "-frames:v", "1", "-q:v", "3", str(dest))
    return dest


RATIOS = {
    "9:16": (720, 1280),
    "1:1": (1080, 1080),
    "16:9": (1280, 720),
}


def reframe_filter(w: int, h: int) -> str:
    """Fit the source inside the target frame over a blurred, scaled copy of itself.

    This is the standard way to reframe vertical UGC for square and landscape
    placements without cropping the speaker's face.
    """
    return (
        f"[0:v]split=2[bg][fg];"
        f"[bg]scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h},boxblur=28:2,eq=brightness=-0.08[bgb];"
        f"[fg]scale={w}:{h}:force_original_aspect_ratio=decrease[fgs];"
        f"[bgb][fgs]overlay=(W-w)/2:(H-h)/2,setsar=1,format=yuv420p[v]"
    )


async def export_ratio(src: Path, dest: Path, ratio: str) -> Path:
    w, h = RATIOS[ratio]
    info = await probe(src)
    args = ["-i", str(src), "-filter_complex", reframe_filter(w, h), "-map", "[v]"]
    if info.get("has_audio"):
        args += ["-map", "0:a?", "-c:a", "aac", "-b:a", "128k"]
    args += ["-c:v", "libx264", "-preset", "veryfast", "-crf", "22", "-movflags", "+faststart", str(dest)]
    await run_ffmpeg(*args)
    return dest


def dumps(o: object) -> str:
    return json.dumps(o, separators=(",", ":"))
