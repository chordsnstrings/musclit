# 3D body prototype (D77, D78)

> The live version is in the worker: `services/worker/src/musclit_worker/body3d.py`, `services/worker/body3d/` and `services/worker/cards/spin.*` (D79). This folder is the original experiment.

Not wired into the platform. A full 3D body (MakeHuman, CC0) is posed to the trainer in every frame and drawn with three.js:
muscles are glowing red regions on the body's surface, so they turn, foreshorten and hide behind limbs like real muscles, from any camera angle.

1. `./fetch_assets.sh`, `npm i` (three.js) and `ln -s ../../services/worker/cards/node_modules/@fontsource fonts` (OFL fonts for the HUD).
2. `python build_body.py male|female [muscle 0.6] [subdiv 2]` makes `body_{g}.bin` + `body_{g}.meta.json`: about 214k vertices,
   skin weights on 23 posed bones, and 14 anatomical muscle masks per vertex (biceps and triceps heads, three quad heads, pec fan, abs with tendinous dips, and so on).
   The female body is the same rig with a softer build; production picks it from a hidden `body` field in the AI plan.
3. `python pose_fit.py CLIP.mp4 body_male.meta.json anim.json --levels lats=1,traps=.6 --pulse wrist_up|hip_up|hip_down` (worker venv: MediaPipe, OpenCV, SciPy).
   A `^` before a level (`front_delts=^.8`) makes that muscle peak in the opposite phase, like the press in a thruster.
   MediaPipe 2D + 3D points, fixed bone lengths, camera by PnP, limbs re-anchored on the 2D points, planted feet on the floor, then one 3x4 transform per bone per frame.
4. `node run.mjs anim body_male anim.json out/x` renders three looks as PNGs: `overlay` (glowing muscles, faint contour body),
   `ghost` (hologram body fitted to the trainer) and `replay3d` (720x1280, hologram figure on a grid floor, camera circling, small HUD).
5. `enc.sh NAME` composites overlay and ghost on the clip with `comp.py` (MediaPipe person mask, so things in front of the person hide the overlay) and encodes the replay.
   `batch.sh clips.txt` runs steps 3–5 for each line (`name|body|levels|pulse|scale|start`; clips in `../clipNAME/in/clip.mp4`), and `assemble.sh` builds the side-by-side review video.

Known gaps: hands stay open (no finger pose); a plate held against the body counts as "person", so muscles can show through it;
the replay's legs wobble on front-on clips; MediaPipe depth noise.
