"""Render placeholder sample assets for MOCK_MODE into frontend/public/samples.

These are synthetic (a rendered product shot with a slow push-in and burned
captions) so the repo ships without third-party media. For a recording, run
the recipe once with MOCK_MODE=false and then `scripts/capture_samples.py
<run_id>` to replace them with real Magic Hour outputs.

    cd backend && .venv/bin/python scripts/make_samples.py
"""

from __future__ import annotations

import asyncio
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.steps._media import FFMPEG, export_ratio, poster  # noqa: E402

OUT = Path(__file__).resolve().parents[2] / "frontend" / "public" / "samples"
W, H = 720, 1280
FPS, SECONDS = 24, 6
HN = "/System/Library/Fonts/HelveticaNeue.ttc"
DIDOT = "/System/Library/Fonts/Supplemental/Didot.ttc"


def font(path: str, size: int, index: int = 0) -> ImageFont.FreeTypeFont:
    try:
        return ImageFont.truetype(path, size, index=index)
    except OSError:
        return ImageFont.load_default(size)


def radial(w: int, h: int, cx: float, cy: float, r: float) -> np.ndarray:
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    d = np.sqrt(((x - cx * w) / (r * w)) ** 2 + ((y - cy * h) / (r * w)) ** 2)
    return np.clip(1 - d, 0, 1)


def render_scene(scale: float = 1.12) -> Image.Image:
    """A product shot: amber dropper bottle on stone under warm rim light."""
    w, h = int(W * scale), int(H * scale)
    # Backdrop: warm charcoal with a soft key light behind the bottle.
    base = np.zeros((h, w, 3), np.float32)
    base[:] = (22, 18, 16)
    glow = radial(w, h, 0.56, 0.40, 0.75) ** 1.6
    base += glow[..., None] * np.array([150, 104, 70], np.float32)
    # Stone ledge
    ledge_y = int(h * 0.70)
    ledge = np.linspace(1, 0.55, h - ledge_y, dtype=np.float32)[:, None, None]
    base[ledge_y:] = np.array([96, 84, 74], np.float32) * ledge
    noise = np.random.default_rng(7).normal(0, 5, (h - ledge_y, w, 1)).astype(np.float32)
    base[ledge_y:] += noise
    img = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(img)

    bw, bh = int(w * 0.30), int(h * 0.34)
    bx, by = (w - bw) // 2, ledge_y - bh
    # Contact shadow
    shadow = Image.new("L", (w, h), 0)
    ImageDraw.Draw(shadow).ellipse((bx - 30, ledge_y - 14, bx + bw + 60, ledge_y + 26), fill=190)
    img.paste((8, 6, 5), mask=shadow.filter(ImageFilter.GaussianBlur(18)))

    # Bottle body with cylindrical shading
    body = np.zeros((bh, bw, 3), np.float32)
    xs = np.linspace(-1, 1, bw, dtype=np.float32)
    shade = 0.35 + 0.65 * np.clip(np.cos(xs * 1.25), 0, 1) ** 0.8
    rim = np.clip((xs - 0.72) * 6, 0, 1) * 0.9
    amber = np.array([176, 92, 28], np.float32)
    body[:] = amber * shade[None, :, None]
    body += (rim[None, :, None] * np.array([255, 196, 130], np.float32))
    spec = np.exp(-((xs + 0.48) ** 2) / 0.004)
    body += spec[None, :, None] * 120
    body_img = Image.fromarray(np.clip(body, 0, 255).astype(np.uint8))
    mask = Image.new("L", (bw, bh), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, bw - 1, bh - 1), radius=int(bw * 0.12), fill=255)
    img.paste(body_img, (bx, by), mask)

    # Shoulder + dropper cap
    nw = int(bw * 0.36)
    nx = (w - nw) // 2
    d.rectangle((nx, by - int(h * 0.025), nx + nw, by + 4), fill=(120, 62, 22))
    cw, ch = int(bw * 0.42), int(h * 0.11)
    cx = (w - cw) // 2
    cap = np.zeros((ch, cw, 3), np.float32)
    cxs = np.linspace(-1, 1, cw, dtype=np.float32)
    cap[:] = (18 + 40 * np.clip(np.cos(cxs * 1.3), 0, 1) ** 2)[None, :, None]
    cap += np.exp(-((cxs + 0.45) ** 2) / 0.006)[None, :, None] * 70
    cap_mask = Image.new("L", (cw, ch), 0)
    ImageDraw.Draw(cap_mask).rounded_rectangle((0, 0, cw - 1, ch - 1), radius=int(cw * 0.18), fill=255)
    cap_top = by - int(h * 0.025) - ch + 6
    img.paste(Image.fromarray(np.clip(cap, 0, 255).astype(np.uint8)), (cx, cap_top), cap_mask)
    # Bulb
    d.ellipse((cx + cw * 0.18, cap_top - ch * 0.55, cx + cw * 0.82, cap_top + 10), fill=(26, 24, 22))

    # Label
    lw, lh = int(bw * 0.78), int(bh * 0.46)
    lx, ly = (w - lw) // 2, by + int(bh * 0.30)
    label = Image.new("RGB", (lw, lh), (234, 226, 212))
    lshade = np.clip(np.cos(np.linspace(-1, 1, lw) * 1.15), 0, 1) ** 0.6
    lab = np.array(label, np.float32) * (0.55 + 0.45 * lshade)[None, :, None]
    label = Image.fromarray(np.clip(lab, 0, 255).astype(np.uint8))
    ld = ImageDraw.Draw(label)
    title = font(DIDOT, int(lh * 0.2), 0)
    ld.text((lw / 2, lh * 0.34), "LUMEN", font=title, fill=(36, 28, 22), anchor="mm")
    small = font(HN, int(lh * 0.07), 10)
    ld.text((lw / 2, lh * 0.60), "NIACINAMIDE 10%", font=small, fill=(70, 58, 48), anchor="mm")
    ld.line((lw * 0.3, lh * 0.70, lw * 0.7, lh * 0.70), fill=(120, 104, 90), width=1)
    ld.text((lw / 2, lh * 0.80), "REPAIR SERUM  30 ML", font=small, fill=(90, 78, 66), anchor="mm")
    img.paste(label, (lx, ly))

    # Ledge reflection hint
    refl = img.crop((bx, by + bh - 60, bx + bw, by + bh)).transpose(Image.FLIP_TOP_BOTTOM)
    refl = Image.blend(Image.new("RGB", refl.size, (60, 50, 44)), refl, 0.22).filter(ImageFilter.GaussianBlur(3))
    img.paste(refl, (bx, ledge_y), mask.resize(refl.size).point(lambda v: v // 3))

    # Film grain + vignette
    arr = np.asarray(img).astype(np.float32)
    vign = 0.55 + 0.45 * radial(w, h, 0.5, 0.45, 1.05) ** 0.7
    arr *= vign[..., None]
    arr += np.random.default_rng(3).normal(0, 3, arr.shape)
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))


WORDS = "Okay, I was skeptical. But three days in, my skin actually feels different. This is the one.".split()


def caption_lines(t: float) -> tuple[list[list[str]], int]:
    """Two-line karaoke caption window, with the index of the active word."""
    per = SECONDS / len(WORDS)
    idx = min(int(t / per), len(WORDS) - 1)
    group = idx // 4
    words = WORDS[group * 4: group * 4 + 4]
    return [words[:2], words[2:]], idx - group * 4


def draw_caption(frame: Image.Image, t: float) -> None:
    d = ImageDraw.Draw(frame)
    f = font(HN, 58, 9)
    lines, active = caption_lines(t)
    y = int(H * 0.68)
    k = 0
    for line in lines:
        if not line:
            continue
        text = " ".join(line).upper()
        total = d.textlength(text, font=f)
        x = (W - total) / 2
        for word in line:
            wtxt = word.upper()
            color = (255, 226, 64) if k == active else (255, 255, 255)
            d.text((x, y), wtxt, font=f, fill=color, stroke_width=5, stroke_fill=(0, 0, 0))
            x += d.textlength(wtxt + " ", font=f)
            k += 1
        y += 70


def render_video(scene: Image.Image, dest: Path, captions: bool) -> None:
    sw, sh = scene.size
    proc = subprocess.Popen(
        [FFMPEG, "-hide_banner", "-loglevel", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24",
         "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-preset", "medium", "-crf", "23",
         "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(dest)],
        stdin=subprocess.PIPE,
    )
    sweep = None
    total = FPS * SECONDS
    for i in range(total):
        t = i / FPS
        p = i / (total - 1)
        z = 1.0 + 0.09 * (p * p * (3 - 2 * p))  # ease in-out push
        cw, ch = sw / z, sh / z
        x0, y0 = (sw - cw) / 2, max(0.0, (sh - ch) / 2 - 10 * p)
        frame = scene.resize((W, H), Image.LANCZOS, box=(x0, y0, x0 + cw, y0 + ch))
        # Light sweep
        if sweep is None:
            yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
            sweep = (xx * 0.8 + yy * 0.35)
        pos = -400 + p * (W * 0.8 + H * 0.35 + 800)
        band = np.exp(-((sweep - pos) ** 2) / (2 * 90 ** 2)) * 0.10
        arr = np.asarray(frame).astype(np.float32) * (1 + band[..., None])
        frame = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
        if captions:
            draw_caption(frame, t)
        proc.stdin.write(frame.tobytes())
    proc.stdin.close()
    proc.wait()


async def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    scene = render_scene()
    still = scene.resize((W, H), Image.LANCZOS)
    still.save(OUT / "image.jpg", quality=90)
    print("image.jpg")

    render_video(scene, OUT / "talking.mp4", captions=False)
    await poster(OUT / "talking.mp4", OUT / "talking.jpg", at=1.0)
    print("talking.mp4")

    render_video(scene, OUT / "subtitled.mp4", captions=True)
    await poster(OUT / "subtitled.mp4", OUT / "subtitled.jpg", at=1.2)
    print("subtitled.mp4")

    for ratio in ("9:16", "1:1", "16:9"):
        slug = ratio.replace(":", "x")
        await export_ratio(OUT / "subtitled.mp4", OUT / f"export-{slug}.mp4", ratio)
        await poster(OUT / f"export-{slug}.mp4", OUT / f"export-{slug}.jpg", at=1.2)
        print(f"export-{slug}.mp4")


if __name__ == "__main__":
    asyncio.run(main())
