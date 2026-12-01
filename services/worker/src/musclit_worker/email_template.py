"""Branded email layout (D72), shared with the web app (apps/web/src/lib/email-template.ts): the markup lives in
packages/content/email/{layout,parts}.html. {{key}} is HTML-escaped; keys ending in _html are inserted as-is."""
import html
import os
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path

DIR = Path(__file__).resolve().parents[4] / "packages/content/email"
_PART = re.compile(r"<!-- ([a-z_]+) -->\n(.*?)(?=\n<!-- [a-z_]+ -->|\s*\Z)", re.S)
_cache = {}


def _load():
    if not _cache:
        _cache["layout"] = (DIR / "layout.html").read_text()
        _cache["parts"] = dict(_PART.findall((DIR / "parts.html").read_text()))
    return _cache


def fill(tpl, values):
    return re.sub(r"\{\{([a-z_]+)\}\}",
                  lambda m: str(values.get(m.group(1), "")) if m.group(1).endswith("_html") else html.escape(str(values.get(m.group(1), ""))),
                  tpl)


def part(name, **values):
    return fill(_load()["parts"].get(name, ""), values)


def app_url():
    return os.environ.get("NEXT_PUBLIC_APP_URL", "https://musclit.com").rstrip("/")


def render(subject, preheader, eyebrow, title, content_html, note):
    return fill(_load()["layout"], {"subject": subject, "preheader": preheader, "eyebrow": eyebrow, "title": title,
                                    "content_html": content_html, "note": note, "app_url": app_url()})


def reel_ready(name, job_id, poster_url=None, style=None, reps=None, kept_days=7, now=None):
    """'Your Reel is ready': the Reel's own poster (linked), the button, a few facts, how long it's kept.
    Returns (subject, html, text)."""
    url = f"{app_url()}/app/reels/{job_id}"
    until = ((now or datetime.now(timezone.utc)) + timedelta(days=kept_days)).strftime("%-d %B")
    subject = f"Your {name} Reel is ready"
    lead = "Download the video, copy the caption and hashtags we wrote for you, and post it."
    facts = [("Style", style), ("Reps", str(reps) if reps else None), ("Kept until", until)]
    content = (part("image", url=url, src=poster_url, alt=f"Your {name} Reel") if poster_url else "") \
        + part("paragraph", text=lead) + part("button", label="Open your Reel", url=url) \
        + part("facts", cells_html="".join(part("fact", label=k, value=v) for k, v in facts if v))
    note = f"We keep the video for {kept_days} days, until {until}, then delete it. Download it to keep it."
    text = f"{subject}.\n\n{lead}\n\nOpen it: {url}\n\n{note}\n\nMusclit · {app_url()}"
    return subject, render(subject, lead, "Reel ready", subject, content, note), text


def reel_failed(name, job_id, refunded=True):
    """The last render attempt failed: say sorry, say the Reel is back, offer a retry. Returns (subject, html, text)."""
    url = f"{app_url()}/app/reels/{job_id}"
    subject = f"We couldn't finish your {name} Reel"
    lead = "Something went wrong on our side while making your Reel. It wasn't your clip, and our team has been told."
    money = "Your Reel has been given back, so this one cost you nothing." if refunded else "You weren't charged for it."
    content = part("paragraph", text=lead) + part("paragraph", text=money) + part("button", label="Try again", url=url)
    note = "Your clip and your choices are saved, so trying again takes one tap. Still stuck? Reply to this email."
    text = f"{subject}.\n\n{lead}\n{money}\n\nTry again: {url}\n\n{note}\n\nMusclit · {app_url()}"
    return subject, render(subject, lead, "Reel not made", "We couldn't finish your Reel", content, note), text
