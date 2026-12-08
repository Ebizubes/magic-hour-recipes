"""Test each live Magic Hour step on its own with the smallest useful input.

Prints Magic Hour's own credit estimate (free) before every paid call and asks
before spending. Each step saves its output so the next one can run later:

    cd backend
    .venv/bin/python scripts/smoke_live.py estimate      # prices every step, spends nothing
    .venv/bin/python scripts/smoke_live.py image          # ~5-10 credits
    .venv/bin/python scripts/smoke_live.py talk           # uses the image above, 3 s at 480p
    .venv/bin/python scripts/smoke_live.py subs           # uses the talking video
    .venv/bin/python scripts/smoke_live.py export         # local ffmpeg, free

Add --yes to skip the confirmation prompt.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from magic_hour import AsyncClient  # noqa: E402

from app.config import FILES_DIR, get_settings  # noqa: E402
from app.models import Artifact  # noqa: E402
from app.steps import get_step  # noqa: E402
from app.steps.base import StepContext  # noqa: E402

STATE = FILES_DIR / "smoke" / "state.json"
SECONDS = 3.0

PARAMS = {
    "image": ("image.generate", {
        "prompt": "Studio portrait of a friendly creator holding a matte amber skincare bottle, soft window light",
        "model": "flux-schnell", "aspect_ratio": "9:16", "resolution": "640px", "style_tool": "ai-photo-generator",
    }),
    "talk": ("video.talking", {
        "script": "Okay. This one actually works.", "engine": "ugc-ad", "model": "ltx-2.5",
        "duration": SECONDS, "resolution": "480p",
    }),
    "subs": ("video.subtitles", {"template": "karaoke"}),
    "export": ("video.export", {"formats": ["9:16", "1:1", "16:9"]}),
}
UPSTREAM = {"talk": ("image", "image"), "subs": ("talk", "video"), "export": ("subs", "video")}


def load() -> dict:
    return json.loads(STATE.read_text()) if STATE.exists() else {}


def save(state: dict) -> None:
    STATE.parent.mkdir(parents=True, exist_ok=True)
    STATE.write_text(json.dumps(state, indent=2))


async def estimate(client: AsyncClient) -> None:
    total = 0
    for name, (step_type, params) in PARAMS.items():
        credits = await get_step(step_type).estimate(client, params, SECONDS)
        total += credits or 0
        print(f"  {name:<7} {step_type:<16} {'?' if credits is None else credits:>5} credits")
    print(f"  {'total':<24} {total:>5} credits")


async def run_step(name: str, client: AsyncClient, yes: bool) -> None:
    settings = get_settings()
    step_type, params = PARAMS[name]
    params = dict(params)
    state = load()
    if name in UPSTREAM:
        src, key = UPSTREAM[name]
        if src not in state:
            sys.exit(f"Run `{src}` first: `{name}` needs its output.")
        params[key] = Artifact.model_validate(state[src])

    step = get_step(step_type)
    cost = await step.estimate(client, params, SECONDS)
    print(f"{name}: {step.tool}, estimated {cost if cost is not None else '?'} credits")
    if cost and not yes and input("Spend these credits? [y/N] ").strip().lower() != "y":
        sys.exit("Cancelled.")

    async def progress(frac: float, msg: str | None = None) -> None:
        print(f"\r  {msg or '':<20} {int(frac * 100):>3}%", end="", flush=True)

    workdir = FILES_DIR / "smoke" / name
    workdir.mkdir(parents=True, exist_ok=True)
    ctx = StepContext("smoke", name, workdir, settings, progress, client)
    t = time.monotonic()
    result = await step.run(ctx, params)
    print(f"\n  done in {time.monotonic() - t:.1f}s, charged {result.credits} credits")
    for key, art in ({"output": result.output} | result.outputs).items():
        if art:
            print(f"  {key}: {art.path or art.url}")
    state[name] = result.output.model_dump()
    save(state)


async def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("what", choices=["estimate", *PARAMS])
    parser.add_argument("--yes", action="store_true")
    args = parser.parse_args()
    settings = get_settings()
    if not settings.api_key:
        sys.exit("Set MAGIC_HOUR_API_KEY in .env first.")
    client = AsyncClient(token=settings.api_key)
    if args.what == "estimate":
        await estimate(client)
    else:
        await run_step(args.what, client, args.yes)


if __name__ == "__main__":
    asyncio.run(main())
