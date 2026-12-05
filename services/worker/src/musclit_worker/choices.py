"""Check and choose: apply the trainer's choices to the plan, and name style previews.

The preview key must match apps/web/src/lib/choices.ts (previewKey) exactly.
"""
import hashlib

from .plan import Plan

DEFAULT_STYLE = "clean_lab"


def apply(plan: Plan, c: dict) -> Plan:
    on = set(c["muscles"])
    return plan.model_copy(update={"display_name": c["name"], "muscles": [m for m in plan.muscles if m.id in on],
                                   "pause_frames": list(c["pauses"])})


def defaults(plan: Plan, pauses, has_logo: bool, spin: bool = False) -> dict:
    return {"name": plan.display_name, "muscles": [m.id for m in plan.muscles], "pauses": list(pauses),
            "style": DEFAULT_STYLE, "logo": has_logo, "sound": True, "spin": spin}


def preview_frame(c: dict, valid, n_frames: int) -> int:
    return int(c["pauses"][0]) if c["pauses"] else (int(valid[0]) if valid else n_frames // 2)


def preview_key(user_id, job_id, style, c: dict, frame: int, logo_key):
    logo = logo_key if (c["logo"] and logo_key) else "-"
    canonical = "|".join([c["name"], ",".join(c["muscles"]), str(frame), logo])
    return f"work/{user_id}/{job_id}/previews/{style}-{hashlib.sha1(canonical.encode()).hexdigest()[:12]}.jpg"
