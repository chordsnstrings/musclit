"""The exercise plan: one Claude vision call per video, or a plan supplied by review / another source."""
import base64
import json
import os
from typing import Literal

from pydantic import BaseModel

DEFAULT_MODEL = "claude-haiku-5-5"
FALLBACK_MODEL = "claude-sonnet-5-5"


class MusclePick(BaseModel):
    id: str
    role: Literal["primary", "secondary", "assist"]
    cue: str


class Plan(BaseModel):
    is_fitness_clip: bool
    exercise_id: str
    display_name: str
    camera_angle: Literal["back", "front", "side_left", "side_right"]
    confidence: float
    muscles: list[MusclePick]
    pause_frames: list[int]
    caption: str
    hashtags: list[str]
    multiple_exercises: bool = False
    source: str = "ai"


def schema(catalogue):
    ex_ids = list(catalogue["exercises"]) + ["unknown"]
    m_ids = list(catalogue["muscles"])
    return {
        "type": "object", "additionalProperties": False,
        "required": ["is_fitness_clip", "exercise_id", "display_name", "camera_angle", "confidence", "muscles",
                     "pause_frames", "caption", "hashtags", "multiple_exercises"],
        "properties": {
            "is_fitness_clip": {"type": "boolean"},
            "exercise_id": {"type": "string", "enum": ex_ids},
            "display_name": {"type": "string"},
            "camera_angle": {"type": "string", "enum": ["back", "front", "side_left", "side_right"]},
            "confidence": {"type": "number"},
            "muscles": {"type": "array", "items": {
                "type": "object", "additionalProperties": False, "required": ["id", "role", "cue"],
                "properties": {"id": {"type": "string", "enum": m_ids},
                               "role": {"type": "string", "enum": ["primary", "secondary", "assist"]},
                               "cue": {"type": "string"}}}},
            "pause_frames": {"type": "array", "items": {"type": "integer"}},
            "caption": {"type": "string"},
            "hashtags": {"type": "array", "items": {"type": "string"}},
            "multiple_exercises": {"type": "boolean"},
        },
    }


SYSTEM = """You analyse short gym videos for a tool that adds muscle overlays to Instagram Reels for personal trainers.
You get a contact sheet (7 columns x 4 rows, each tile labelled with its frame number) and body-point motion curves.
Pick the exercise from the catalogue (or "unknown"), the camera angle, the muscles that work (primary, secondary,
assist) with a short plain-English coaching cue each, and 1-3 frame numbers where the video should pause (the
catalogue says which extreme of the rep to pause on). Write a short caption that starts with the exercise name and 3-5 specific hashtags (Instagram allows 5). Set is_fitness_clip
to false for anything that isn't someone exercising. Set multiple_exercises to true if the clip shows more than one
different exercise (warm-ups and set-up moves don't count); then describe the main one. confidence is 0-1 for the
exercise choice."""


def ai_plan(job_dir, catalogue, model=DEFAULT_MODEL, picked=None):
    """Needs MUSCLIT_ANTHROPIC_API_KEY. Not ANTHROPIC_API_KEY, so it never collides with a developer's own setup."""
    import anthropic

    key = os.environ.get("MUSCLIT_ANTHROPIC_API_KEY")
    if not key:
        raise RuntimeError("MUSCLIT_ANTHROPIC_API_KEY is not set")
    client = anthropic.Anthropic(api_key=key, base_url=os.environ.get("MUSCLIT_ANTHROPIC_BASE_URL", "https://api.anthropic.com"))
    sheet = base64.standard_b64encode(open(os.path.join(job_dir, "sheet.jpg"), "rb").read()).decode()
    curves = json.load(open(os.path.join(job_dir, "curves.json")))
    cat = {k: {"name": v["name"], "pause_at": v["pause_at"], "rep_signal": v["rep_signal"],
               "muscles": [m["id"] for m in v["muscles"]]} for k, v in catalogue["exercises"].items()}
    payload = {"catalogue_exercises": cat, "muscle_ids": list(catalogue["muscles"]), "motion_curves": curves}
    if picked:  # what the trainer chose on "What are you filming?"; a hint, not the answer
        payload["trainer_says_exercise"] = picked
    text = json.dumps(payload)
    resp = client.messages.create(
        model=model, max_tokens=4000, system=SYSTEM,
        messages=[{"role": "user", "content": [
            {"type": "image", "source": {"type": "base64", "media_type": "image/jpeg", "data": sheet}},
            {"type": "text", "text": text}]}],
        output_config={"format": {"type": "json_schema", "schema": schema(catalogue)}, "effort": "low"},
    )
    if resp.stop_reason in ("refusal", "max_tokens"):
        raise RuntimeError(f"plan call stopped: {resp.stop_reason}")
    body = next(b.text for b in resp.content if b.type == "text")
    plan = Plan.model_validate({**json.loads(body), "source": f"ai:{model}"})
    plan = plan.model_copy(update={"hashtags": plan.hashtags[:5]})  # Instagram allows 5 per post
    usage = resp.usage.model_dump() if hasattr(resp.usage, "model_dump") else dict(resp.usage)
    return plan, usage
