"""The pre-payment review: everything the trainer sees before paying, in plain words.

Combines the free quality check, the exercise plan and the wrong-angle guard. "fail" means we can't make a good
Reel from this clip (never charged); "warn" means it will work but could be cleaner (the trainer decides).
"""
from .plan import exercise_of
from .qc import RULES
from .templates import view_key

NICE = {"side": "the side", "front": "the front", "back": "behind"}


def review(analysis, plan, catalogue, templates, geo, picked=None):
    checks = [dict(c) for c in analysis["qc"]["checks"]]

    def add(level, code, msg):
        checks.append({"level": level, "code": code, "message": msg, "rule": RULES[code]})

    # Any exercise works: the catalogue's tuned entry, or the AI's description of one it doesn't list (D74).
    known = plan.exercise_id in catalogue["exercises"]
    described = plan.exercise is not None and plan.exercise_id != "unknown" and bool(plan.muscles)
    ex = exercise_of(catalogue, plan) if plan.is_fitness_clip and (known or described) else None
    if not plan.is_fitness_clip:
        add("fail", "not_fitness", "This doesn't look like an exercise video.")
    elif ex is None:
        add("fail", "unsupported_exercise", "We couldn't tell which exercise this is. Film one exercise, side-on, with "
            "your whole body in view, and upload it again.")
    if picked and ex is not None and picked != plan.exercise_id and picked in catalogue["exercises"]:
        add("warn", "picked_mismatch", f"You chose {catalogue['exercises'][picked]['name']}, but this looks like "
            f"{ex['name']}. Check the exercise before you continue.")
    if plan.multiple_exercises:
        name = ex["name"] if ex else "one exercise"
        add("warn", "multiple_exercises", f"This video has more than one exercise. Trim it to just the {name} for a cleaner Reel.")
    if ex is not None:
        view = geo["view"]
        film = ex.get("filming") or {}
        best = film.get("view", ex["views"][0])  # the exact angle for this exercise
        primaries = [m.id for m in plan.muscles if m.role == "primary"]
        drawable = [m for m in primaries if view in templates.get(m, {})]
        if geo["foreshortened_share"] > 0.5:
            add("fail", "foreshortened", f"You're facing towards the camera for most of the video, so the muscles can't be "
                f"shown accurately. Film the {ex['name']} from {NICE[best]}.")
        elif primaries and not drawable:
            add("fail", "angle_unsupported", f"We can't show the main muscles from this angle. Film the {ex['name']} from "
                f"{NICE[best]}.")
        elif view != best:
            add("warn", "angle", f"For the best result, film the {ex['name']} from {NICE[best]}. From {NICE[view]} some "
                f"muscles are harder to show.")
        elif geo["foreshortened_share"] > 0.15:
            add("warn", "foreshortened", "In parts of the video you face the camera, so the overlay is left off there.")
        if film.get("one_arm") and view == "side" and geo.get("far_arm_share", 0) > 0.5:
            add("warn", "far_arm", "Turn around so your working arm is the one nearest the camera. We show the arm doing the "
                "work.")
        if view_key(plan.camera_angle) != view:
            add("info", "angle_disagree", f"Plan says {plan.camera_angle}, body points say {geo['camera_angle']}; using body points.")
    levels = [c["level"] for c in checks]
    verdict = "fail" if "fail" in levels else "warn" if "warn" in levels else "pass"
    return {"verdict": verdict, "charge_allowed": verdict != "fail",
            "checks": sorted(checks, key=lambda c: {"fail": 0, "warn": 1, "info": 2}[c["level"]])}
