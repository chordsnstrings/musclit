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


# Body-point curves that can mark reps (reps.signals), described for the AI.
SIGNALS = {
    "wrist_y": "height of the hands: curls, presses, raises, rows, push-ups",
    "top_wrist_y": "height of the higher hand: one-arm lifts (single-arm rows, presses, snatches)",
    "elbow_y": "height of the elbows: rows and raises where the elbows travel most",
    "shoulder_y": "height of the shoulders: hinges (RDLs, good mornings), push-ups, sit-ups, crunches",
    "hip_y": "height of the hips: squats, deadlifts, lunges, hip thrusts, glute bridges, step-ups",
    "knee_y": "height of the knees: leg raises, knee drives, high knees",
    "shoulder_minus_wrist": "hands relative to the shoulders: pull-ups, pull-downs, overhead presses",
}
GROUPS = ["Back", "Chest", "Shoulders", "Arms", "Legs", "Glutes", "Core", "Full body"]


class MusclePeak(BaseModel):
    id: str
    peak: float


class ExerciseSpec(BaseModel):
    """How to treat an exercise that isn't in the catalogue, as the AI describes it (D74)."""
    group: str = "Full body"
    rep_signal: str = "wrist_y"
    pause_at: Literal["min", "max"] = "min"
    best_view: Literal["side", "front", "back"] = "side"
    one_arm: bool = False
    split_stance: bool = False
    muscle_peaks: list[MusclePeak] = []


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
    exercise: ExerciseSpec | None = None
    body: Literal["male", "female"] = "male"  # which 3D body to fit (D78); never shown
    source: str = "ai"


def exercise_of(cat, plan):
    """The exercise to render: the catalogue entry when there is one (tuned), otherwise the AI's description."""
    ex = cat["exercises"].get(plan.exercise_id)
    if ex is not None:
        return ex
    e = plan.exercise
    if e is None:  # older plans, or no description
        return {"name": plan.display_name, "group": "Training", "rep_signal": "wrist_y", "pause_at": "min", "views": [],
                "custom": True}
    return {"name": plan.display_name, "group": e.group if e.group in GROUPS else "Training",
            "rep_signal": e.rep_signal if e.rep_signal in SIGNALS else "wrist_y", "pause_at": e.pause_at,
            "views": [e.best_view], "lead_leg": e.split_stance, "filming": {"view": e.best_view, "one_arm": e.one_arm},
            "peaks": {p.id: {"peak": min(1.0, max(0.0, p.peak))} for p in e.muscle_peaks}, "custom": True}


def schema(catalogue):
    ex_ids = list(catalogue["exercises"]) + ["other", "unknown"]
    m_ids = list(catalogue["muscles"])
    return {
        "type": "object", "additionalProperties": False,
        "required": ["is_fitness_clip", "exercise_id", "display_name", "camera_angle", "confidence", "muscles",
                     "pause_frames", "caption", "hashtags", "multiple_exercises", "exercise", "body"],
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
            "body": {"type": "string", "enum": ["male", "female"]},
            "exercise": {
                "type": "object", "additionalProperties": False,
                "required": ["group", "rep_signal", "pause_at", "best_view", "one_arm", "split_stance", "muscle_peaks"],
                "properties": {
                    "group": {"type": "string", "enum": GROUPS},
                    "rep_signal": {"type": "string", "enum": list(SIGNALS)},
                    "pause_at": {"type": "string", "enum": ["min", "max"]},
                    "best_view": {"type": "string", "enum": ["side", "front", "back"]},
                    "one_arm": {"type": "boolean"},
                    "split_stance": {"type": "boolean"},
                    "muscle_peaks": {"type": "array", "items": {
                        "type": "object", "additionalProperties": False, "required": ["id", "peak"],
                        "properties": {"id": {"type": "string", "enum": m_ids}, "peak": {"type": "number"}}}},
                }},
        },
    }


SYSTEM = """You analyse short gym videos for a tool that adds muscle overlays to Instagram Reels for personal trainers.
You get a contact sheet (7 columns x 4 rows, each tile labelled with its frame number) and body-point motion curves.
Name the exercise, the camera angle, the muscles that work (primary, secondary, assist) with a short plain-English
coaching cue each, and 1-3 frame numbers where the video should pause on the rep's key moment. Write a short caption
that starts with the exercise name and 3-5 specific hashtags (Instagram allows 5). Set is_fitness_clip to false for
anything that isn't someone exercising. Set multiple_exercises to true if the clip shows more than one different
exercise (warm-ups and set-up moves don't count); then describe the main one. confidence is 0-1 for the exercise choice.

Every exercise must work, not just the catalogue. If it is in the catalogue, use its id. If it isn't, set exercise_id
to "other", use its usual gym name as display_name, and pick its muscles from muscle_ids. Only use "unknown" if you
can't tell what exercise it is.

Always fill `exercise` (for catalogue exercises, copy the catalogue's rep_signal and pause_at):
- rep_signal: the body-point curve that moves most clearly once per rep (see rep_signals).
- pause_at: which end of that curve is the key moment to freeze on (usually peak contraction, or the bottom of a
  squat-type lift): "min" = smallest value, "max" = largest. Image y grows downwards, so for *_y curves "min" is the
  highest position. The catalogue shows how known exercises are set.
- best_view: the camera angle that shows the primary muscles best.
- one_arm: one arm works at a time. split_stance: one leg in front of the other (lunges, split squats).
- muscle_peaks: for each muscle, where in the rep it works hardest: 1 = at the pause moment, 0 = the opposite end.

body: "female" or "male", the build of the person training. It only picks which 3D body model to fit and is never
shown or mentioned anywhere."""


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
    payload = {"catalogue_exercises": cat, "muscle_ids": list(catalogue["muscles"]), "rep_signals": SIGNALS,
               "motion_curves": curves}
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
