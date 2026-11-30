# Pipeline test: results (30 Nov 2026)

**Question:** does the processing workflow (clip in, Instagram-ready Reel out) work?
**Answer:** yes, end to end, on real public-domain gym footage. The list below says what is solid, what failed and what needs work.

The analysis step was done by Claude in the dev session, standing in for the Haiku 5.5 API call, because the environment has no API key yet. The real call is written (`musclit plan`) but hasn't run.

## What ran
`services/worker` CLI with 4 commands:
- `prep`: fixtures only. Trims a clip and crops landscape footage to 9:16.
- `analyse`: normalise, pose tracking, quality check, contact sheet, motion curves.
- `plan`: the Claude call.
- `render`: overlays, brackets, cards, freeze-frame pauses, audio, 1080×1920 MP4.

Two styles were built from config alone: Clean Lab and Bold Sport.

| Clip (public domain, Internet Archive) | What it really is | Quality check | Reps found | Result |
|---|---|---|---|---|
| kb_press (17 s, vertical, front) | Double kettlebell press | pass | 3 of 4 (the last lockout is at the clip's end) | Good Reel, both styles |
| kb_snatch (40 s, landscape cropped to 9:16, side) | One-arm kettlebell snatch | warn (dark, partly out of frame) | 16 lockouts, correct | Good Reel, both styles |
| kb_combo (15 s, vertical, front) | Front squat, then push-ups and renegade rows | warn (framing) | 3 (the squat was counted as a rep) | **Failure case:** chest overlay lands on the head |
| deadlift_lowcam (29 s, vertical) | Floor-level camera, plates blocking the body | **fail** (framing 15%) | n/a | Correctly rejected; never charged |

## Timing on this 4-vCPU dev box

| Clip | Analyse | Render (both styles) | CPU seconds |
|---|---|---|---|
| 17 s clip | 35 s (pose: 27 s) | 20 s per style | about 110 |
| 40 s clip | 63 s (pose: 54 s) | 57 s per style | about 190 |

- **Projected for a 60 s clip:** about 3.5 min on 4 vCPU, or about 6–7 min on the stage-1 2-vCPU Droplet. **The spec's 2-minute target is missed** for long clips; it's met for typical 15–20 s clips on 4 vCPU.
- **Compute cost:** about $0.002 per video at DigitalOcean rates, well inside the $0.03 budget. Speed is the constraint, not cost.

## Worked
- **Pose tracking:** MediaPipe followed the body reliably (visibility 0.82–0.99) in a cluttered gym, in both front and side views.
- **Rep detection:** rep counts and pauses snapped to real lockouts. 16/16 on the snatch once one-arm lifts follow the working arm.
- **Overlays:** soft red shapes with no outline, plus brackets, track the body. Front-view shoulders and triceps look right.
- **Cards:** HTML/CSS cards rendered by headless Chromium look clean. A second style needed only a YAML file (D9 confirmed).
- **Quality check:** it rejected the bad deadlift clip, with a plain-English reason.
- **Audio:** the pause freezes are filled with the preceding audio and crossfades, then normalised to −14 LUFS.

## Failed or needed fixing (fixed during the test)
1. **Cards covered the kettlebell at lockout.** Cards now go in free space around the whole body, including held weights, measured once per clip. During pauses the header hides if the head or hands are under it.
2. **Dark-clothes false positive.** A black outfit made a usable clip "too dark". Darkness now fails a clip only when tracking also suffers.
3. **One-arm lifts:** averaging both wrists blurred the reps. Added a `top_wrist_y` signal.
4. **Brackets around several muscles** made one huge box. They now frame a single muscle.
5. **Opaque cards had no alpha channel.** Fixed on load.
6. **Overlays were too faint.** Raised the red strength and tightened the soft edge.

## Still to do (feeds the plan)
1. **Speed.**
   - Run pose at 15 fps and interpolate (roughly halves pose time).
   - Benchmark the lite model.
   - Profile per-frame compositing.
   - Consider a 4-vCPU Droplet at stage 1.
2. **Wrong-angle guard.**
   - A push-up filmed from the front puts the chest overlay on the head, because the torso is foreshortened.
   - Before payment, warn when the camera angle isn't in the exercise's recommended `views`.
   - Skip overlays when the torso is strongly foreshortened (torso length small relative to shoulder width).
3. **Clips with several exercises.** Add `multiple_exercises` to the plan schema, and ask the trainer to trim the clip.
4. **Template quality.**
   - Side-view shapes are crude; glutes are an oval.
   - This is the M2 work: the template editor plus a coach pass. The geometry (anchoring to body points, near side, facing direction) works.
5. **Rep at the clip edge:** a peak on the last frames isn't counted. Pad the signal before peak detection.
6. **Worker image:** MediaPipe needs `libegl1` and `libgles2`.
7. **Sourcing CC0 footage.**
   - Wikimedia blocks file downloads from cloud IPs (HTTP 429). Internet Archive works, but its licence tags are uploader-asserted.
   - Harvest from a non-cloud machine, or download by hand, then log each file in `media/LICENSES.csv`.
8. **The real Haiku 5.5 call:** add `MUSCLIT_ANTHROPIC_API_KEY` to the environment and run `musclit plan out/<clip>`.

## Re-run it
```bash
cd services/worker && uv venv --python 3.12 && uv pip install -e . && (cd cards && npm i)
apt-get install -y libegl1 libgles2   # MediaPipe runtime
# models: pose_landmarker_full.task / _heavy.task from storage.googleapis.com/mediapipe-models into models/
.venv/bin/musclit prep fixtures/raw/28kgx-2-4.mp4 fixtures/clips/kb_press.mp4 --t0 2 --t1 19
.venv/bin/musclit analyse fixtures/clips/kb_press.mp4 out/kb_press
.venv/bin/musclit render out/kb_press --plan out/kb_press/plan.json --style clean_lab
```

---

## Round 2: speed, wrong-angle guard, filming guide (same day)

### Speed (2 vCPU, the stage-1 Droplet size, pinned with `taskset`)

| 40 s snatch clip | Before | After |
|---|---|---|
| Analyse | 91 s | **31 s** |
| Render (one style) | 67 s | **49 s** |
| Total | 158 s | **80 s** |

- 17 s press clip: analyse 19 s, render 22 s. **Projected 60 s clip: about 2 minutes on 2 vCPU** (was about 4), and about 1 minute on 4 vCPU.
- **What changed:**
  - Pose runs at 15 fps on 480 px frames that ffmpeg decodes and scales in its own process, then landmarks are interpolated back to 30 fps.
  - Normalising runs alongside pose tracking and outputs frames already fitted to 1080×1920, so the render loop never resizes (the resize was 15 s of 45 in the profile).
  - The contact sheet is built from tiles kept during tracking, so there's no second decode.
  - Card blending is precomputed, and the overlay is blurred at half resolution.
- **Kept:** the full pose model (the lite model saved only 3 s) and x264 `veryfast` (`superfast` saves about 15% but doubles the file size). Render is now limited by the encoder: about real time for the output length on 2 vCPU.
- **Accuracy unchanged:** same rep counts. The last rep at a clip's edge is now counted too (press 4/4, snatch 17/17).

### Wrong-angle guard (`musclit review`, shown before payment)
- **Camera view from body points:** a big depth gap between the shoulders means a side view; which shoulder appears on which side tells front from back. Body points override the plan's angle. The back view is untested (no fixture yet).
- **Foreshortening:** 2D torso length ÷ 3D torso length. Below 0.5 the overlay is switched off (fading in and out, ignoring flickers under 8 frames), and no pause is placed there.
- **Verdicts:**
  - More than half the clip foreshortened, or no template for the main muscles from this view: **fail, not charged**.
  - Angle not in the exercise's recommended views: **warn**.
  - The plan's `multiple_exercises` flag: **warn, "trim to one exercise"**.

| Clip | Review | What the trainer sees |
|---|---|---|
| kb_press | pass | none |
| kb_snatch | warn | Body leaves the frame at times · a bit dark · tip: 15 to 30 s is ideal |
| kb_combo | **fail (not charged)** | Facing the camera for most of the video, film the Push-Up from the side · trim to one exercise |
| deadlift_lowcam | **fail** (quality check) | Whole body needs to be in the video · hands or weight leave the top |

### Filming guide (dos and don'ts)
- `packages/content/filming-guide.yaml` is the single source:
  - 11 rules
  - 4 onboarding cards
  - CC0-only photos
- **New rules from the test:** right angle per exercise (floor exercises side-on), one exercise per clip, room above your head for overhead lifts, phone never on the floor, 15–30 s ideal, 1080p at 30 fps.
- Every quality-check and review message carries its rule id (`qc.RULES`), so the app shows the matching photo. `tests/test_guide.py` keeps the code, the map and the guide in sync.
- **New check:** headroom (hands or weight leaving the top of the frame).
- A draft do/don't sheet made from fixture frames is for review only; the final photos must be CC0.
