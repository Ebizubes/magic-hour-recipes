"""Copy the outputs of a real (MOCK_MODE=false) UGC Ad run into the mock samples.

After this, mock mode replays real Magic Hour outputs: ideal for recording a
smooth demo without waiting on queues or spending credits again.

    cd backend && .venv/bin/python scripts/capture_samples.py run_abc123
"""

from __future__ import annotations

import asyncio
import shutil
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app import store  # noqa: E402
from app.config import get_settings  # noqa: E402
from app.steps._media import poster, run_ffmpeg  # noqa: E402

NAMES = {"image.generate": "image", "video.talking": "talking", "video.subtitles": "subtitled"}


async def main(run_id: str) -> None:
    run = store.get_run(run_id)
    if not run:
        sys.exit(f"Run {run_id} not found")
    if run.mode != "live" or run.status != "completed":
        sys.exit(f"Run {run_id} is {run.mode}/{run.status}; capture needs a completed live run")
    out = get_settings().samples_dir
    for step in run.steps:
        if step.type == "video.export":
            for ratio, art in step.outputs.items():
                slug = ratio.replace(":", "x")
                shutil.copy(art.path, out / f"export-{slug}.mp4")
                await poster(Path(art.path), out / f"export-{slug}.jpg", at=1.2)
                print(f"export-{slug}.mp4")
        elif step.type in NAMES and step.output and step.output.path:
            name = NAMES[step.type]
            src = Path(step.output.path)
            if step.type == "image.generate":
                await run_ffmpeg("-i", str(src), "-q:v", "3", str(out / "image.jpg"))
                print("image.jpg")
            else:
                shutil.copy(src, out / f"{name}.mp4")
                await poster(src, out / f"{name}.jpg", at=1.0)
                print(f"{name}.mp4")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("usage: capture_samples.py <run_id>")
    asyncio.run(main(sys.argv[1]))
