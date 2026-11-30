"""ffprobe / ffmpeg helpers."""
import json
import subprocess

import numpy as np

SR = 48000


def probe(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-print_format", "json", "-show_streams", "-show_format", path],
                         capture_output=True, text=True, check=True).stdout
    d = json.loads(out)
    v = next(s for s in d["streams"] if s["codec_type"] == "video")
    rot = 0
    for sd in v.get("side_data_list") or []:
        if "rotation" in sd:
            rot = int(float(sd["rotation"]))
    if "rotate" in (v.get("tags") or {}):
        rot = int(v["tags"]["rotate"])
    w, h = int(v["width"]), int(v["height"])
    if abs(rot) % 180 == 90:
        w, h = h, w
    num, den = (v.get("avg_frame_rate") or "30/1").split("/")
    fps = float(num) / float(den) if float(den) else 30.0
    return {"w": w, "h": h, "fps": round(fps, 3), "duration": float(d["format"].get("duration") or 0),
            "has_audio": any(s["codec_type"] == "audio" for s in d["streams"]), "codec": v.get("codec_name"),
            "hdr": v.get("color_transfer") in ("smpte2084", "arib-std-b67")}


def normalize(src, dst, t0=0.0, t1=None, crop=None, wait=True):
    """30 fps CFR H.264, height capped at 1920, AAC 48 kHz. crop=(w,h,x,y) is for fixture prep only.
    wait=False returns the running process so pose tracking can run alongside it.
    TODO(prod): tone-map HDR (HLG/PQ) to BT.709 when probe()['hdr']."""
    vf = []
    if crop:
        vf.append("crop=%d:%d:%d:%d" % crop)
    # fit the 1080x1920 Reel frame here (up or down), so the render loop never resizes
    vf += ["scale=w=1080:h=1920:force_original_aspect_ratio=decrease:force_divisible_by=2", "fps=30", "format=yuv420p"]
    cmd = ["ffmpeg", "-v", "error", "-y", "-ss", f"{t0:.3f}"]
    if t1:
        cmd += ["-to", f"{t1:.3f}"]
    # -g 30: a keyframe every second, so the preview step can grab exact frames quickly
    cmd += ["-i", src, "-vf", ",".join(vf), "-c:v", "libx264", "-preset", "superfast", "-crf", "19", "-g", "30",
            "-c:a", "aac", "-b:a", "160k", "-ar", str(SR), "-ac", "2", dst]
    if not wait:
        return subprocess.Popen(cmd)
    subprocess.run(cmd, check=True)


def read_audio(path):
    """Decode audio to float32 stereo at 48 kHz; None if the file has no audio."""
    p = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-vn", "-f", "f32le", "-ac", "2", "-ar", str(SR), "-"],
                       capture_output=True)
    if p.returncode != 0 or not p.stdout:
        return None
    return np.frombuffer(p.stdout, np.float32).reshape(-1, 2).copy()
