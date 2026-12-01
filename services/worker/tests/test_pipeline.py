"""Catalogue plan (no AI key) and the verdict -> status contract with the web app."""
import numpy as np

from musclit_worker import pipeline, queue_worker
from musclit_worker.render import load_yaml


def _landmarks(tmp_path, reps=4, n=300):
    t = np.arange(n)
    L = np.full((n, 33, 4), 0.5, np.float32)
    L[..., 3] = 1.0
    wrist = 0.45 + 0.2 * np.cos(2 * np.pi * reps * t / n)  # lowest y (= hands highest) mid-cycle
    L[:, 15, 1] = L[:, 16, 1] = wrist
    np.savez_compressed(tmp_path / "landmarks.npz", smooth=L)
    return wrist


def test_catalogue_plan_uses_pick_and_real_rep_peaks(tmp_path):
    cat = load_yaml("packages/catalogue/catalogue.yaml")
    wrist = _landmarks(tmp_path)
    plan = pipeline.catalogue_plan(tmp_path, cat, "overhead_press", {"camera_angle": "front"})
    assert plan.exercise_id == "overhead_press" and plan.source == "catalogue"
    assert [m.id for m in plan.muscles] == [m["id"] for m in cat["exercises"]["overhead_press"]["muscles"]]
    assert 1 <= len(plan.pause_frames) <= 3
    assert all(wrist[f] < 0.3 for f in plan.pause_frames)  # paused at lockout (hands highest)
    assert plan.caption and all(h.startswith("#") for h in plan.hashtags)


def test_unknown_pick_is_rejected_before_payment(tmp_path):
    cat = load_yaml("packages/catalogue/catalogue.yaml")
    plan = pipeline.catalogue_plan(tmp_path, cat, "other", {"camera_angle": "front"})
    analysis = {"qc": {"checks": []}, "geometry": {"view": "front", "camera_angle": "front", "foreshortened_share": 0}}
    res = pipeline.review_job(tmp_path, analysis, plan)
    assert res["verdict"] == "fail" and not res["charge_allowed"]
    assert queue_worker.STATUS[res["verdict"]] == "rejected"


def test_every_verdict_maps_to_a_web_status():
    assert set(queue_worker.STATUS) == {"pass", "warn", "fail"}
    assert set(queue_worker.STATUS.values()) <= {"review", "qc_warning", "rejected"}


def test_preview_key_matches_web_app():
    """Same cases as apps/web/src/lib/choices.test.ts: both sides must name a preview identically."""
    from musclit_worker import choices as ch
    c = {"name": "Lat Pulldown", "muscles": ["lats", "biceps"], "pauses": [30, 90], "logo": True}
    assert ch.preview_key("u1", "j1", "clean_lab", c, 30, "logos/u1/1.png") == "work/u1/j1/previews/clean_lab-5d0c1f0678bd.jpg"
    assert ch.preview_key("u1", "j1", "scoreboard", {**c, "logo": False}, 30, "logos/u1/1.png") == \
        "work/u1/j1/previews/scoreboard-08c6a7072c49.jpg"


def test_choices_apply_keeps_plan_order_and_pauses():
    from musclit_worker import choices as ch
    from musclit_worker.plan import Plan
    plan = Plan(is_fitness_clip=True, exercise_id="lat_pulldown", display_name="Lat Pulldown", camera_angle="back",
                confidence=0.9, muscles=[{"id": i, "role": r, "cue": ""} for i, r in
                                         (("lats", "primary"), ("biceps", "secondary"), ("traps", "assist"))],
                pause_frames=[10], caption="", hashtags=[])
    p = ch.apply(plan, {"name": "Pulldown", "muscles": ["traps", "lats"], "pauses": [30, 90]})
    assert p.display_name == "Pulldown" and [m.id for m in p.muscles] == ["lats", "traps"] and p.pause_frames == [30, 90]


def test_logo_sits_in_the_safe_area_for_every_corner():
    import numpy as np
    from musclit_worker.render import CORNERS, OH, OW, SAFE_BOTTOM, SAFE_TOP, Card, logo_rect
    logo = Card(np.zeros((150, 150, 4), np.uint8))
    for corner in CORNERS:
        x0, y0, x1, y1 = logo_rect(logo, corner)
        assert 0 < x0 < x1 < OW and SAFE_TOP <= y0 < y1 <= OH - SAFE_BOTTOM


def test_lead_leg_follows_the_front_ankle_not_the_near_side():
    """Lunge (catalogue lead_leg): the working leg is the forward one, whichever side faces the camera."""
    import numpy as np
    from musclit_worker.templates import lead_sides

    N = 6
    P = np.zeros((N, 33, 2))
    # facing right (+x); frames 0-1 feet together, 2-3 left ankle forward, 4 together again, 5 right ankle forward
    left_x = [500, 500, 700, 700, 500, 400]
    right_x = [500, 500, 400, 400, 500, 700]
    P[:, 27, 0], P[:, 28, 0] = left_x, right_x
    torso = np.full(N, 400.0)  # switch only when the ankles are > 60 px apart
    assert lead_sides(P, 1, "R", torso) == ["L", "L", "L", "L", "L", "R"]  # before the first step: the first clear lead
    assert lead_sides(P, -1, "R", torso) == ["R", "R", "R", "R", "R", "L"]  # facing left flips which ankle is forward
    assert lead_sides(np.zeros((3, 33, 2)), 1, "R", np.full(3, 400.0)) == ["R", "R", "R"]  # feet never split: near side


def test_overlay_lights_up_only_near_each_reps_key_point():
    """Playback overlay strength: full at the key point (where the Reel pauses), off at the other end of the rep."""
    import numpy as np
    from musclit_worker.reps import activation, find_reps

    t = np.arange(0, 300)  # 10 s at 30 fps, 4 squats: hip_y peaks (bottom) every 2.5 s
    hip_y = 0.55 + 0.1 * np.sin(2 * np.pi * t / 75 - np.pi / 2)
    peaks = find_reps(hip_y, "max")
    a = activation(hip_y, "max", peaks)
    assert len(peaks) == 4 and all(a[p] == 1.0 for p in peaks)
    valleys = [p + 37 for p in peaks[:-1]]  # standing tall between reps
    assert all(a[v] < 0.02 for v in valleys)
    halfway = [p + 18 for p in peaks[:-1]]  # mid-way up: fading out, not full
    assert all(0.0 <= a[h] < 0.5 for h in halfway)
    assert a[:5].max() < 0.02  # before the first rep: off
    assert (activation(hip_y, "max", []) == 1).all()  # no reps found: stays on, as before
