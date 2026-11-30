"""Every media file is licensed, logged for the credits page, and every file the guide or catalogue points to exists."""
import csv
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[3]
ALLOWED = {"CC0-1.0", "PDM-1.0", "PD-USGov", "Unsplash-License", "Pexels-License", "Coverr-License", "Mixkit-Free", "CC-BY-4.0"}


def manifest():
    return {r["path"]: r for r in csv.DictReader(open(ROOT / "media/LICENSES.csv"))}


def test_every_media_file_is_in_the_manifest_with_an_allowed_licence():
    m = manifest()
    files = [str(p.relative_to(ROOT)) for p in (ROOT / "media").rglob("*") if p.is_file() and p.name != "LICENSES.csv"]
    assert files
    missing = [f for f in files if f not in m]
    assert not missing, missing
    bad = {k: v["license"] for k, v in m.items() if v["license"] not in ALLOWED}
    assert not bad, bad
    gone = [k for k in m if k.startswith("media/") and not (ROOT / k).exists()]
    assert not gone, gone


def test_guide_and_catalogue_media_exist():
    guide = yaml.safe_load((ROOT / "packages/content/filming-guide.yaml").read_text())
    paths = [p for r in guide["rules"] for side in ("do", "dont") for p in r["media"][side]]
    cat = yaml.safe_load((ROOT / "packages/catalogue/catalogue.yaml").read_text())
    for k, e in cat["exercises"].items():
        f = e["filming"]
        assert f["view"] in ("side", "back", "front") and f["height"] and f["distance_m"] and f["tip"], k
        paths += [p for p in (f.get("photo"), f.get("dont_photo")) if p]
        paths.append(f"media/guide/exercises/{k}.png")
    missing = [p for p in paths if not (ROOT / p).exists()]
    assert not missing, missing


def test_walkthrough_fills_for_every_exercise():
    import importlib.util
    spec = importlib.util.spec_from_file_location("walkthrough", ROOT / "scripts/content/walkthrough.py")
    wt = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(wt)
    guide = yaml.safe_load((ROOT / "packages/content/filming-guide.yaml").read_text())
    step_ids = {s["id"] for s in guide["walkthrough"]["steps"]}
    assert all(r["walkthrough_step"] in step_ids for r in guide["rules"])
    cat = yaml.safe_load((ROOT / "packages/catalogue/catalogue.yaml").read_text())
    for ex_id in cat["exercises"]:
        w = wt.walkthrough(ex_id)  # raises if a placeholder can't be filled
        missing = [m for s in w["steps"] for m in s["media"] if not (ROOT / m).exists()]
        assert not missing, (ex_id, missing)
