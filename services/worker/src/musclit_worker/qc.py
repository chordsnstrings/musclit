"""Free quality check, run before any AI call. Messages are written for trainers, not engineers.
Each check names the filming-guide rule it enforces (packages/content/filming-guide.yaml), so the app can show the
matching do/don't photo next to the message."""
import numpy as np

from .pose import KEY

LIMITS = {  # tuned on fixtures; move to config later
    "framing_fail": 0.5, "framing_warn": 0.85,
    "headroom_warn": 0.05,
    "dark_fail": 45, "dark_warn": 70, "backlight_warn": 45,
    "people_fail": 0.2,
    "track_fail": 0.4, "track_warn": 0.6,
    "shake_fail": 8.0, "shake_warn": 3.0,
    "long_warn": 35.0,
}


# check / review code -> filming-guide rule (packages/content/filming-guide.yaml). Kept in sync by tests.
RULES = {
    "landscape": "vertical", "shake": "vertical",
    "framing": "whole_body", "no_person": "whole_body",
    "headroom": "headroom",
    "too_long": "clean_reps", "long": "clean_reps",
    "too_short": "one_exercise", "multiple_exercises": "one_exercise", "not_fitness": "one_exercise",
    "tracking": "clear_view",
    "dark": "light", "backlight": "light",
    "people": "one_person",
    "angle": "angle", "angle_unsupported": "angle", "foreshortened": "angle", "far_arm": "angle",
    "unsupported_exercise": None, "angle_disagree": None, "picked_mismatch": None,
}


def check(meta, L, stats):
    out = []

    def add(level, code, msg, value=None):
        out.append({"level": level, "code": code, "message": msg, "rule": RULES[code],
                    "value": None if value is None else round(float(value), 3)})

    if meta["w"] > meta["h"]:
        add("fail", "landscape", "Film vertically: hold the phone upright.")
    if meta["duration"] > 60.5:
        add("fail", "too_long", "Keep the video under 60 seconds.", meta["duration"])
    elif meta["duration"] > LIMITS["long_warn"]:
        add("info", "long", "Tip: 15 to 30 seconds (2 to 5 reps) makes a punchier Reel and is ready faster.",
            meta["duration"])
    if meta["duration"] < 3:
        add("fail", "too_short", "The video is too short. Film 2 to 5 full reps.", meta["duration"])
    valid = ~np.isnan(L[:, 0, 0]) if len(L) else np.array([False])
    found = valid.mean()
    if found < 0.6:
        add("fail", "no_person", "We couldn't see a person in most of the video.", found)
        return _verdict(out)

    V = L[valid]
    inside = lambda j: (V[:, j, 0] > 0.01) & (V[:, j, 0] < 0.99) & (V[:, j, 1] > 0.01) & (V[:, j, 1] < 0.99)
    head = (V[:, 0, 3] > 0.5) & inside(0)
    # Both feet in the frame. Side-on, the far ankle hides behind the near leg and a plate can cover the near one,
    # so a hidden foot still counts as in frame, as long as a foot is clearly seen for most of the video.
    feet = inside(27) & inside(28)
    framed = (head & feet).mean()
    feet_seen = ((V[:, 27, 3] > 0.5) | (V[:, 28, 3] > 0.5)).mean()
    if feet_seen < 0.5:
        framed = min(framed, feet_seen)
    msg = "Your whole body needs to be in the video, head to feet. Step back a little."
    if framed < LIMITS["framing_fail"]:
        add("fail", "framing", msg, framed)
    elif framed < LIMITS["framing_warn"]:
        add("warn", "framing", "Part of your body leaves the frame at times. " + msg, framed)

    top = np.nanmin(V[:, [15, 16, 19, 20], 1], axis=1)
    headroom = float((top < 0.02).mean())
    if headroom > LIMITS["headroom_warn"]:
        add("warn", "headroom", "Your hands or the weight go out of the top of the video. Leave space above your head.",
            headroom)

    lp = np.nanmedian(stats["luma_person"])
    vis = float(np.nanmean(V[:, KEY, 3]))
    if lp < LIMITS["dark_fail"] and vis < LIMITS["track_warn"]:  # dark clothes alone shouldn't fail a clip
        add("fail", "dark", "The video is too dark. Film somewhere brighter.", lp)
    elif lp < LIMITS["dark_warn"]:
        add("warn", "dark", "The video is a bit dark. More light makes the overlay more accurate.", lp)
    if np.nanmedian(stats["luma_frame"]) - lp > LIMITS["backlight_warn"]:
        add("warn", "backlight", "There's bright light behind you. Turn so the light is on you.", lp)

    multi = (stats["counts"] >= 2).mean()
    if multi > LIMITS["people_fail"]:
        add("fail", "people", "More than one person is in the video. Film one person at a time.", multi)

    if vis < LIMITS["track_fail"]:
        add("fail", "tracking", "We couldn't follow your body clearly. Wear fitted clothes and keep equipment out of the way.",
            "clear_view", vis)
    elif vis < LIMITS["track_warn"]:
        add("warn", "tracking", "Parts of your body are hard to see. Fitted clothes and a clear view help.", vis)

    shake = float(np.median(stats["shift_px"])) if len(stats["shift_px"]) else 0.0
    if shake > LIMITS["shake_fail"]:
        add("fail", "shake", "The camera is moving. Put the phone on a tripod or prop it up.", shake)
    elif shake > LIMITS["shake_warn"]:
        add("warn", "shake", "The camera moves a little. A tripod gives a cleaner result.", shake)
    return _verdict(out, metrics={"person_found": found, "framed": framed, "headroom_out": headroom, "luma_person": lp,
                                  "visibility": vis, "multi_person": multi, "shake_px": shake})


def _verdict(checks, metrics=None):
    levels = [c["level"] for c in checks]
    level = "fail" if "fail" in levels else "warn" if "warn" in levels else "pass"
    return {"verdict": level, "checks": checks, "metrics": {k: round(float(v), 3) for k, v in (metrics or {}).items()}}
