"""The filming guide, the quality check and the review must agree on rule ids and check codes."""
import re
from pathlib import Path

import yaml

from musclit_worker.qc import RULES

ROOT = Path(__file__).resolve().parents[3]
SRC = Path(__file__).resolve().parents[1] / "src" / "musclit_worker"


def guide():
    return yaml.safe_load((ROOT / "packages/content/filming-guide.yaml").read_text())


def test_every_code_maps_to_a_guide_rule():
    ids = {r["id"] for r in guide()["rules"]}
    assert {v for v in RULES.values() if v} <= ids


def test_guide_checked_by_codes_exist():
    for r in guide()["rules"]:
        for code in r["checked_by"]:
            assert code in RULES, (r["id"], code)
            assert RULES[code] == r["id"] or code == "tracking", (r["id"], code)  # tracking serves clear_view + clothes


def test_every_emitted_code_is_mapped():
    codes = set()
    for f in ("qc.py", "review.py"):
        codes |= set(re.findall(r'add\(\s*"(?:fail|warn|info)",\s*"([a-z_]+)"', (SRC / f).read_text()))
    assert codes and codes <= set(RULES), codes - set(RULES)
    calls = sum(len(re.findall(r'add\(\s*"(?:fail|warn|info)"', (SRC / f).read_text())) for f in ("qc.py", "review.py"))
    named = sum(len(re.findall(r'add\(\s*"(?:fail|warn|info)",\s*"[a-z_]+",', (SRC / f).read_text())) for f in ("qc.py", "review.py"))
    assert calls == named, "an add() call is missing its code"


def test_onboarding_is_short():
    assert 3 <= sum(r.get("onboarding", False) for r in guide()["rules"]) <= 5  # trainers, not manuals
