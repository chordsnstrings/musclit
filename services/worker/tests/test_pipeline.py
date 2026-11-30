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
