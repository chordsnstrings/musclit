"""3D turn-around (D79): when it is offered, the camera path, the hand-over with the footage and the style colours."""
import numpy as np

from musclit_worker import body3d, choices
from musclit_worker.plan import Plan, schema
from musclit_worker.render import load_yaml


def _standing(n=60):
    """A person standing in the middle of the frame, every point clearly visible (normalised coords)."""
    L = np.zeros((n, 33, 4), np.float32)
    ys = np.linspace(0.1, 0.9, 33)
    L[..., 0], L[..., 1], L[..., 3] = 0.5, ys, 0.95
    return L


def test_offered_only_when_the_whole_body_is_in_shot():
    L = _standing()
    assert body3d.ok_at(L, 30)
    feet_cut = L.copy()
    feet_cut[:, [27, 28], 1] = 1.08  # ankles below the frame
    assert not body3d.ok_at(feet_cut, 30)
    hidden = L.copy()
    hidden[:, [0, 11, 12, 23, 24], 3] = 0.2  # head and torso not tracked
    assert not body3d.ok_at(hidden, 30)
    lost = L.copy()
    lost[25:35] = np.nan  # nobody found around the pause
    assert not body3d.ok_at(lost, 30)
    assert body3d.pick_frame(feet_cut, [10, 30]) is None
    assert body3d.pick_frame(L, [10, 30]) == 10


def test_timeline_hands_over_to_the_footage_at_both_ends():
    tl = body3d.timeline()
    assert len(tl) == body3d.N_FRAMES == 168  # 5.6 s at 30 fps
    assert 0 < tl[0]["hp"] < 1 and tl[0]["wipe_up"] == 0  # the paused frame's card starts fading, no 3D shown yet
    assert tl[-1]["wipe_down"] == 1 and tl[-1]["hp"] == 1  # scan line back below the feet: the playing frame
    assert tl[0]["bg"] == 0 and tl[-1]["bg"] == 0
    assert all(p["bg"] == 0 for p in tl if p["wipe_up"] is not None or p["wipe_down"] is not None)  # no hard edge
    us = [p["u"] for p in tl]
    assert us == sorted(us) and us[0] == 0 and us[-1] == 1
    assert sum(0 < p["u"] < 1 and p["bg"] < 1 for p in tl) > 5  # the camera is already moving as the backdrop fades
    assert max(p.get("card", 0) for p in tl) == 1  # the style's header card shows while the camera turns


def test_camera_starts_and_ends_on_the_real_camera():
    J = np.zeros((33, 3))
    J[:, 0], J[:, 1] = np.linspace(-0.3, 0.3, 33), np.linspace(0.9, -0.8, 33)  # standing 3 m away (GL: -z ahead)
    J[:, 2] = -3.0
    ft = {"K": np.array([[1000.0, 0, 540], [0, 1000.0, 960], [0, 0, 1]]), "J": J, "up": [0, 1, 0]}
    vs = body3d.views(ft, 1.0, 0, 0, 1080, 1920)
    for v in (vs[0], vs[-1]):
        assert np.allclose(np.array(v["cam"]).reshape(4, 4), np.eye(4), atol=1e-6)
        assert v["wipe"] > v["box"][3]  # scan line below the feet: nothing 3D on screen yet / any more
    assert vs[body3d.WIPE_UP[1]]["wipe"] is None and min(v["wipe"] for v in vs if v["wipe"] is not None) < 0
    mid = np.array(vs[len(vs) // 2]["cam"]).reshape(4, 4).T  # column-major -> row-major
    assert np.linalg.norm(mid[:3, 3]) > 1.0  # the camera has moved round the body
    x0, y0, x1, y1 = vs[0]["box"]
    assert x0 < 540 < x1 and y0 < 960 < y1  # body box on screen around the person


def test_colours_come_from_the_style():
    dark, light = load_yaml("packages/styles/dark_minimal/style.yaml"), load_yaml("packages/styles/clean_lab/style.yaml")
    cd, cl = body3d.colors(dark), body3d.colors(light)
    assert cd["line"] == dark["brackets"]["color"] and cd["muscle"] == dark["overlay"]["color"]
    assert sum(cl["line"]) < sum(light["pad_color"]) / 2  # dark lines on a light backdrop
    for c in (cd, cl):
        assert all(0 <= v <= 255 for k in ("line", "muscle", "hot", "bgIn", "bgOut") for v in c[k])


def test_body_choice_is_in_the_plan_and_spin_in_the_choices():
    assert "body" in schema(load_yaml("packages/catalogue/catalogue.yaml"))["required"]
    plan = Plan(is_fitness_clip=True, exercise_id="squat", display_name="Squat", camera_angle="front", confidence=1,
                muscles=[{"id": "quads", "role": "primary", "cue": ""}, {"id": "erectors", "role": "assist", "cue": ""}],
                pause_frames=[30], caption="", hashtags=[])
    assert plan.body == "male"
    assert body3d.levels(plan) == {"quads": 1.0, "erectors": 0.3}
    assert choices.defaults(plan, [30], False)["spin"] is False
    assert choices.defaults(plan, [30], False, spin=True)["spin"] is True


def test_both_sides_get_the_better_tracked_posture():
    """Owner: "follow the best posture for both sides". The far (badly tracked) arm and leg take the near side's shape."""
    J = np.zeros((33, 3))
    J[11], J[12], J[23], J[24] = [0.2, 0.5, 3], [-0.2, 0.5, 3], [0.1, 0, 3], [-0.1, 0, 3]
    for (a, b), d in (((13, 14), [0.05, -0.3, -0.1]), ((25, 26), [0.02, -0.45, -0.15])):
        J[a] = J[a - 2 if a == 13 else 23] + d  # good side: elbow / knee bent forwards
    J[15], J[27] = J[13] + [0, -0.25, -0.15], J[25] + [0, -0.45, 0.05]
    J[14], J[16] = J[12] + [0, -0.3, 0.1], J[12] + [0, -0.55, 0.3]  # far arm drifted backwards
    J[26], J[28] = J[24] + [0, -0.4, 0.25], J[24] + [0, -0.9, 0.2]  # far leg: knee bent the wrong way
    vis = np.full(33, 0.95)
    vis[[14, 16, 26, 28]] = 0.4
    S = body3d.symmetric(J, vis)
    mirror = np.array([-1, 1, 1])
    unit = lambda v: v / np.linalg.norm(v)  # noqa: E731
    for (pa, a), (pb, b) in (((11, 13), (12, 14)), ((13, 15), (14, 16)), ((23, 25), (24, 26)), ((25, 27), (26, 28))):
        assert np.allclose(S[a], J[a]) and np.allclose(unit(S[b] - S[pb]), unit(S[a] - S[pa]) * mirror, atol=1e-6)
    assert np.isclose(np.linalg.norm(S[14] - S[12]), np.linalg.norm(J[14] - J[12]))  # far arm keeps its length
    one_arm = body3d.symmetric(J, vis, arms=False)
    assert np.allclose(one_arm[16], J[16]) and np.allclose(one_arm[28], S[28])
