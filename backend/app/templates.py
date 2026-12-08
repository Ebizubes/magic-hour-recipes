"""Preset recipes shown in the sidebar."""

from __future__ import annotations

from .models import Recipe, RecipeInput, RecipeStep

PRODUCT_PROMPT = (
    "Studio portrait of a friendly creator in her late 20s holding a matte amber skincare bottle "
    "toward the camera, soft window light, neutral backdrop, 35mm photo, shallow depth of field"
)
SCRIPT = "Okay, I was skeptical. But three days in, my skin actually feels different. This is the one."


def _ugc_ad() -> Recipe:
    return Recipe(
        id="tpl_ugc_ad",
        template="ugc-ad",
        name="UGC Ad",
        description="One prompt and one script in. Talking spokesperson ad with captions, exported for every placement.",
        inputs=[
            RecipeInput(key="image_prompt", label="Image prompt", kind="textarea", default=PRODUCT_PROMPT),
            RecipeInput(key="script", label="Script", kind="textarea", default=SCRIPT),
        ],
        steps=[
            RecipeStep(id="image", type="image.generate",
                       params={"prompt": "$inputs.image_prompt", "model": "flux-schnell", "aspect_ratio": "9:16",
                               "resolution": "640px", "style_tool": "ai-photo-generator", "image_url": ""}),
            RecipeStep(id="talk", type="video.talking",
                       params={"image": "$steps.image.output", "script": "$inputs.script", "engine": "ugc-ad",
                               "model": "ltx-2.5", "duration": 5, "resolution": "480p", "voice": ""}),
            RecipeStep(id="subs", type="video.subtitles",
                       params={"video": "$steps.talk.output", "template": "karaoke"}),
            RecipeStep(id="export", type="video.export",
                       params={"video": "$steps.subs.output", "formats": ["9:16", "1:1", "16:9"]}),
        ],
    )


def _multilingual() -> Recipe:
    return Recipe(
        id="tpl_multilingual",
        template="multilingual-promo",
        name="Multilingual Promo",
        description="Shoot once in English, dub with the same voice and lip sync, caption in the new language.",
        inputs=[
            RecipeInput(key="image_prompt", label="Image prompt", kind="textarea", default=PRODUCT_PROMPT),
            RecipeInput(key="script", label="Script", kind="textarea", default=SCRIPT),
        ],
        steps=[
            RecipeStep(id="image", type="image.generate",
                       params={"prompt": "$inputs.image_prompt", "model": "flux-schnell", "aspect_ratio": "9:16",
                               "resolution": "640px", "style_tool": "ai-photo-generator", "image_url": ""}),
            RecipeStep(id="talk", type="video.talking",
                       params={"image": "$steps.image.output", "script": "$inputs.script", "engine": "ugc-ad",
                               "model": "ltx-2.5", "duration": 5, "resolution": "480p", "voice": ""}),
            RecipeStep(id="dub", type="video.translate",
                       params={"video": "$steps.talk.output", "target_language": "Spanish", "resolution": "480p"}),
            RecipeStep(id="subs", type="video.subtitles",
                       params={"video": "$steps.dub.output", "template": "highlight"}),
            RecipeStep(id="export", type="video.export",
                       params={"video": "$steps.subs.output", "formats": ["9:16", "1:1", "16:9"]}),
        ],
    )


def _talking_product() -> Recipe:
    return Recipe(
        id="tpl_talking_product",
        template="talking-product",
        name="Talking Product Shot",
        description="A hero product shot that speaks in a chosen voice. Voice Generator into Talking Photo.",
        inputs=[
            RecipeInput(key="image_prompt", label="Product prompt", kind="textarea",
                        default="A matte amber glass skincare bottle with a minimalist label on travertine stone, "
                                "warm rim light, deep shadows, product photography"),
            RecipeInput(key="script", label="Script", kind="textarea",
                        default="Ten ingredients. Zero filler. Meet the serum your routine was missing."),
        ],
        steps=[
            RecipeStep(id="image", type="image.generate",
                       params={"prompt": "$inputs.image_prompt", "model": "flux-schnell", "aspect_ratio": "9:16",
                               "resolution": "640px", "style_tool": "ai-photo-generator", "image_url": ""}),
            RecipeStep(id="talk", type="video.talking",
                       params={"image": "$steps.image.output", "script": "$inputs.script",
                               "engine": "talking-photo", "model": "ltx-2.5", "duration": 5,
                               "resolution": "480p", "voice": "cv-0001"}),
            RecipeStep(id="export", type="video.export",
                       params={"video": "$steps.talk.output", "formats": ["9:16", "1:1", "16:9"]}),
        ],
    )


TEMPLATES: list[Recipe] = [_ugc_ad(), _multilingual(), _talking_product()]


def get_template(template_id: str) -> Recipe | None:
    return next((t.model_copy(deep=True) for t in TEMPLATES if t.id == template_id), None)
