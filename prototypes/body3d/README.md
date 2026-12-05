# 3D body prototype (D77)

Not wired into the platform. A full 3D body (MakeHuman, CC0) is posed to the trainer in every frame and drawn with three.js:
muscles are soft red regions on the body's surface, so they turn, foreshorten and hide behind limbs like real muscles, from any camera angle.

1. `./fetch_assets.sh` and `npm i` (three.js).
2. `python build_body.py male 0.6 1` makes `body_male.json`: mesh (one Loop subdivision), skin weights on 23 posed bones, 14 muscle regions per vertex.
3. `python pose_fit.py CLIP.mp4 body_male.json anim.json --levels lats=1,traps=.6 --pulse wrist_up` (worker venv: MediaPipe, OpenCV, SciPy).
   MediaPipe 2D + 3D points, fixed bone lengths, camera by PnP, limbs re-anchored on the 2D points, planted feet on the floor, then one 3x4 transform per bone per frame.
4. `node run.mjs anim body_male.json anim.json out/x` renders `overlay` (muscles only), `ghost` (fitted body shown) and `replay3d` (clay figure, camera circling) as PNGs; `enc.sh` composites them.

Known gaps: muscle shapes are a first pass; hands stay open (no finger pose); the replay's legs wobble on front-on clips; MediaPipe depth noise.
