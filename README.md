# Recipes for Magic Hour (demo)

Magic Hour has dozens of excellent single tools. Real customers chain them: generate a spokesperson, make it talk, caption it, cut it for every placement. Today that is four tabs, four async jobs and a lot of downloading and re-uploading. **Recipes** turns that chain into one saved pipeline: build it visually once, swap the inputs, run it again, or call it with a single `POST /recipes/{id}/run`. Every step is a real Magic Hour API call made with the official `magic_hour` Python SDK.

![Recipes: UGC Ad pipeline running](docs/screenshot.png)

<!-- Replace with a 60s GIF of: Run, nodes lighting up, outputs gallery, Run again, Use via API. -->

## What it does

- **Visual editor.** Steps are connected nodes. Click one to edit its settings; every field comes from the step's own schema.
- **Live runs.** Run streams events over SSE: each node lights up in turn with live status, elapsed time and credits, then fades in a thumbnail of its output. A terminal-style run log sits at the bottom.
- **Outputs gallery.** The default recipe ends with 9:16, 1:1 and 16:9 cuts side by side (`TIKTOK / REELS`, `FEED`, `YOUTUBE`), hover to play, download one or all.
- **Run again.** Change only the inputs. Steps whose inputs did not change are reused from cache at 0 credits; the dialog shows the plan before you spend anything.
- **Failure and retry.** A failed step shows its error on the node, with *Retry from here*, which reruns that step and everything after it, never the steps before.
- **Use via API.** A slide-over with cURL, Python and Node snippets for `POST /recipes/{id}/run` and the response shape. This is the point: one API call replaces four or more async jobs.
- **Cost up front.** The top bar shows the estimated cost before you run, from Magic Hour's free estimate API in live mode.

Templates: **UGC Ad** (Image → Talking video → Subtitles → Export), **Multilingual Promo** (adds AI Video Translator dubbing), **Talking Product Shot** (Voice Generator → Talking Photo).

## Run it

Requirements: Python 3.11+, Node 20+. ffmpeg is bundled through `imageio-ffmpeg`, so you do not need it installed.

```bash
make setup
```

```bash
make dev
```

`make dev` (same as `npm run dev`) starts both: the API on http://localhost:8787 and the app on http://localhost:3000. Open the app at 1440×900 for the best layout.

### Mock mode and live mode

`.env` (created from `.env.example` by `make setup`):

| Variable | Meaning |
| --- | --- |
| `MOCK_MODE=true` | Default. Every step waits 2–6 s and returns the bundled samples in `frontend/public/samples` with plausible credit counts. Spends nothing. The UI is identical in both modes. |
| `MOCK_MODE=false` | Steps call the real Magic Hour API. Needs `MAGIC_HOUR_API_KEY` (from https://magichour.ai/developer). |
| `MOCK_FAIL_STEP=subs` | Mock only. That step fails once after each server start, to show the failed state and *Retry from here* in a recording. |

### Testing the live API cheaply

Test each step on its own with a tiny input before chaining them. The script prints Magic Hour's own estimate (free) and asks before spending:

```bash
cd backend && .venv/bin/python scripts/smoke_live.py estimate
```

Then, one at a time: `image` (flux-schnell, 640px), `talk` (UGC Ad, ltx-2.5, 3 s at 480p, uses the image), `subs` (uses the talking video), `export` (local ffmpeg, free). Each saves its output so the next one can pick it up.

To make mock mode look exactly like a real run, copy a finished live run's outputs into the samples:

```bash
make capture RUN=run_xxxxxxxxxxxx
```

## API

All routes are under `/v1` on the backend.

| Route | |
| --- | --- |
| `POST /v1/recipes/{id}/run` | Run a saved recipe (or template) with `{"inputs": {...}}`. Returns the run id plus `events_url` and `poll_url`. |
| `GET /v1/runs/{id}/events` | Server-sent events: `step_started`, `step_progress`, `step_completed`, `step_failed`, `run_completed`. Replays history, resumable with `?after=seq`. |
| `GET /v1/runs/{id}` | Poll instead of streaming. Includes `outputs` when complete. |
| `POST /v1/runs/{id}/retry` | `{"from_step": "subs"}`: rerun from a step, keeping earlier outputs. |
| `POST /v1/estimate` | Price a recipe before running it. |
| `GET /v1/runs/{id}/download.zip` | All outputs. |
| `GET/POST/PUT/DELETE /v1/recipes` | Saved recipes. `GET /v1/templates`, `GET /v1/step-types` for the editor. |

```bash
curl -X POST http://localhost:8787/v1/recipes/tpl_ugc_ad/run \
  -H 'content-type: application/json' \
  -d '{"inputs": {"script": "Three days in and my skin feels different."}}'
```

## How it is built

```
frontend/   Next.js (App Router, TypeScript), Tailwind, React Flow, Framer Motion
backend/    FastAPI, magic_hour SDK (AsyncClient), SSE, SQLite, ffmpeg
  app/runner.py      resolves $inputs / $steps refs, runs steps in order, emits events, caches by lineage
  app/steps/         one file per step type, auto-discovered
  app/templates.py   the three starter recipes
  scripts/           smoke_live.py, capture_samples.py, make_samples.py
```

A recipe is plain JSON: ordered steps, each with a `type` and `params`. Params can reference run inputs (`$inputs.script`) or earlier outputs (`$steps.image.output`), which is also how the editor draws the edges.

```json
{
  "id": "image", "type": "image.generate",
  "params": { "prompt": "$inputs.image_prompt", "model": "flux-schnell", "aspect_ratio": "9:16" }
}
```

Caching is keyed by lineage: a step's key covers its type, its params, the inputs it reads and the keys of the steps upstream of it. Change the script and only the steps downstream of the script rerun.

### Adding a step type

One file in `backend/app/steps/`. Subclass `Step`, declare its fields, implement `run` (live), `mock` and optionally `estimate`. It is registered automatically and appears in the editor's *Add step* menu with a generated settings form. Nothing in the runner or the frontend changes, which is how this grows to cover every one of Magic Hour's 100+ tools.

```python
from ._mh import asset_ref, save_download, wait_for_project
from .base import Field, Step, StepResult


class FaceSwapStep(Step):
    type = "video.face_swap"
    label = "Face swap"
    tool = "Face Swap Video"
    description = "Swap a face into a video."
    output_kind = "video"
    fields = [
        Field("video", "Video", is_input=True),
        Field("face_url", "Face", "upload"),
    ]
    mock_credits = 60

    async def run(self, ctx, p):
        video = p["video"]
        created = await ctx.client.v1.face_swap.create(
            assets={
                "video_source": "file",
                "video_file_path": await asset_ref(ctx, video),
                "image_file_path": p["face_url"],
            },
            start_seconds=0.0,
            end_seconds=video.duration or 5.0,
        )
        done = await wait_for_project(ctx, "video", created.id, expected_seconds=60)
        art = await save_download(ctx, done.downloads[0].url, "swapped", "video", ".mp4")
        return StepResult(output=art, credits=done.credits_charged, project_id=created.id)

    async def mock(self, ctx, p):
        await self.simulate(ctx, ["Queued", "Swapping"])
        return StepResult(output=ctx.sample("talking.mp4", "video"), credits=self.mock_credits)
```

`asset_ref` uploads local files when needed and passes Magic Hour CDN URLs straight through, so chained steps do not re-upload.

## Why this matters for Magic Hour

- **Agencies reuse workflows.** The customers who spend the most do the same chain every day for different clients. A saved recipe turns that into one click with new inputs, and makes Magic Hour the place the workflow lives.
- **One API call replaces four or more async jobs.** Developers today write the create, poll, download, re-upload loop for every tool. `POST /recipes/{id}/run` with one event stream is a much smaller integration, and a much stickier one.
- **More credit usage per user.** Every run is several paid generations instead of one, and *Run again* makes the next run nearly free to start. Templates also show users tools they would not have found on their own.
