"""Deploy Musclit staging on DigitalOcean App Platform, in its own project. Idempotent: run it again to update.

    DIGITALOCEAN_TOKEN=... services/worker/.venv/bin/python infra/do/deploy.py [--branch NAME]
(In cloud dev sessions the token is injected by the network proxy, so it can be left unset.)

Creates or reuses, all in the DO project "Musclit" (other projects and resources are never touched, D58):
  - Managed Postgres 16 "musclit-pg" and Managed Valkey 8 "musclit-valkey" (BLR1, smallest size), firewalled to the app
  - a Spaces bucket (SGP1: BLR1 refuses new buckets for this account) with a bucket-scoped key, CORS for the app's origin and a 7-day lifecycle on uploads/renders/work
  - the App Platform app "musclit-staging": web (apps/web/Dockerfile) + worker (services/worker/Dockerfile), built from
    the public GitHub repo. Secrets are generated once and live only in App Platform (encrypted), never in the repo.
"""
import argparse
import json
from pathlib import Path
import subprocess
import os
import secrets
import sys
import time
import urllib.error
import urllib.request

import boto3
from botocore.config import Config

API = "https://api.digitalocean.com/v2"
TOKEN = os.environ.get("DIGITALOCEAN_TOKEN", "proxy-injected")
REGION, APP_REGION = "blr1", "blr"
# Spaces: BLR1 refuses new buckets for this account (tested 30 Nov 2026); SGP1 is the nearest region that allows them.
SPACES_REGION = "sgp1"
PROJECT, APP = "Musclit", "musclit-staging"
PG, VALKEY = "musclit-pg", "musclit-valkey"
REPO = "https://github.com/chordsnstrings/musclit.git"


def api(method, path, body=None, ok=(200, 201, 202, 204)):
    req = urllib.request.Request(API + path, method=method, data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Authorization": f"Bearer {TOKEN}", "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            raw = r.read()
            return json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        if e.code in ok:
            return {}
        raise SystemExit(f"{method} {path} -> {e.code}: {e.read().decode()[:500]}")


def log(msg):
    print(f"[deploy] {msg}", flush=True)


def project():
    for p in api("GET", "/projects?per_page=200")["projects"]:
        if p["name"] == PROJECT:
            return p
    log(f"creating project {PROJECT}")
    return api("POST", "/projects", {"name": PROJECT, "purpose": "Web Application", "environment": "Staging",
                                      "description": "Musclit: muscle-map Reels for trainers (staging)"})["project"]


def database(name, engine, version, project_id):
    for d in api("GET", "/databases").get("databases") or []:
        if d["name"] == name:
            return d
    log(f"creating {engine} {name}")
    return api("POST", "/databases", {"name": name, "engine": engine, "version": version, "region": REGION,
                                      "size": "db-s-1vcpu-1gb", "num_nodes": 1, "project_id": project_id})["database"]


def wait_online(db_id, name):
    for _ in range(90):
        d = api("GET", f"/databases/{db_id}")["database"]
        if d["status"] == "online":
            return d
        log(f"waiting for {name} ({d['status']})")
        time.sleep(20)
    raise SystemExit(f"{name} did not come online")


def spaces_client(key, secret):
    return boto3.client("s3", region_name=SPACES_REGION, endpoint_url=f"https://{SPACES_REGION}.digitaloceanspaces.com",
                        aws_access_key_id=key, aws_secret_access_key=secret, config=Config(s3={"addressing_style": "virtual"}))


def spaces(project_id, existing_app):
    """Bucket + a key scoped to it. Reuses the bucket and key already set on the app when there is one."""
    bucket = f"musclit-{project_id[:8]}"
    env = {e["key"]: e.get("value") for e in (existing_app or {}).get("spec", {}).get("envs", [])}
    if env.get("S3_BUCKET") == bucket and env.get("S3_ACCESS_KEY_ID"):
        return bucket, None  # already configured: keep the key App Platform holds (encrypted)
    log("creating a temporary Spaces key to create the bucket")
    tmp = api("POST", "/spaces/keys", {"name": f"{bucket}-setup", "grants": [{"bucket": "", "permission": "fullaccess"}]})["key"]
    try:
        s3 = spaces_client(tmp["access_key"], tmp["secret_key"])
        for attempt in range(24):  # a new key can take a while to work everywhere: retry until it does
            try:
                s3.head_bucket(Bucket=bucket)
                break
            except Exception as e:
                code = getattr(e, "response", {}).get("Error", {}).get("Code")
                if code in ("404", "NoSuchBucket", "NotFound"):
                    try:
                        s3.create_bucket(Bucket=bucket)
                        log(f"created bucket {bucket}")
                        break
                    except Exception as ce:
                        log(f"bucket not created yet ({getattr(ce, 'response', {}).get('Error', {}).get('Code', ce)}), retrying")
                time.sleep(5)
        else:
            raise SystemExit("couldn't create the Spaces bucket")
        s3.put_bucket_lifecycle_configuration(Bucket=bucket, LifecycleConfiguration={"Rules": [
            {"ID": f"expire-{p}", "Prefix": f"{p}/", "Status": "Enabled", "Expiration": {"Days": 7}} for p in ("uploads", "renders", "work")]})
        api("POST", f"/projects/{project_id}/resources", {"resources": [f"do:space:{bucket}"]})
        scoped = api("POST", "/spaces/keys", {"name": f"{bucket}-app", "grants": [{"bucket": bucket, "permission": "readwrite"}]})["key"]
    finally:
        api("DELETE", f"/spaces/keys/{tmp['access_key']}")
        log("temporary key deleted")
    return bucket, scoped


def set_cors(bucket, origins):
    """Browser uploads go straight to Spaces from these origins. CORS needs a full-access key: use a temporary one
    (deleted again), like bucket creation. Runs on every deploy, so a new domain is picked up."""
    tmp = api("POST", "/spaces/keys", {"name": f"{bucket}-cors", "grants": [{"bucket": "", "permission": "fullaccess"}]})["key"]
    try:
        return _put_cors(spaces_client(tmp["access_key"], tmp["secret_key"]), bucket, origins)
    finally:
        api("DELETE", f"/spaces/keys/{tmp['access_key']}")


def _put_cors(s3, bucket, origins):
    for _ in range(24):
        try:
            s3.put_bucket_cors(Bucket=bucket, CORSConfiguration={"CORSRules": [
                {"AllowedOrigins": origins, "AllowedMethods": ["PUT", "GET"], "AllowedHeaders": ["*"], "ExposeHeaders": ["ETag"], "MaxAgeSeconds": 3600}]})
            return True
        except Exception:
            time.sleep(5)
    raise SystemExit("couldn't set the bucket's CORS rule")


def env(key, value, secret=False, scope="RUN_AND_BUILD_TIME"):
    e = {"key": key, "value": value, "scope": scope}
    if secret:
        e["type"] = "SECRET"
    return e


def app_spec(branch, bucket, scoped, existing, domain=None):
    old = {e["key"]: e for e in (existing or {}).get("spec", {}).get("envs", [])}
    keep = lambda k, make: old[k] if k in old else make()  # secrets: generated once, then kept (App Platform returns them encrypted)
    git = {"repo_clone_url": REPO, "branch": branch}
    envs = [
        env("NODE_ENV", "production", scope="RUN_TIME"),
        env("DATABASE_URL", "${pg.DATABASE_URL}", scope="RUN_TIME"), env("PG_CA_CERT", "${pg.CA_CERT}", scope="RUN_TIME"),
        env("REDIS_URL", "${valkey.DATABASE_URL}", scope="RUN_TIME"), env("REDIS_CA_CERT", "${valkey.CA_CERT}", scope="RUN_TIME"),
        env("BETTER_AUTH_URL", "${APP_URL}"), env("NEXT_PUBLIC_APP_URL", "${APP_URL}"),
        keep("BETTER_AUTH_SECRET", lambda: env("BETTER_AUTH_SECRET", secrets.token_urlsafe(48), secret=True, scope="RUN_TIME")),
        keep("CRON_SECRET", lambda: env("CRON_SECRET", secrets.token_urlsafe(32), secret=True, scope="RUN_TIME")),
        env("S3_ENDPOINT", f"https://{SPACES_REGION}.digitaloceanspaces.com", scope="RUN_TIME"), env("S3_REGION", SPACES_REGION, scope="RUN_TIME"),
        env("S3_BUCKET", bucket, scope="RUN_TIME"), env("S3_FORCE_PATH_STYLE", "false", scope="RUN_TIME"),
        old["S3_ACCESS_KEY_ID"] if not scoped and "S3_ACCESS_KEY_ID" in old else env("S3_ACCESS_KEY_ID", scoped["access_key"], secret=True, scope="RUN_TIME"),
        old["S3_SECRET_ACCESS_KEY"] if not scoped and "S3_SECRET_ACCESS_KEY" in old else env("S3_SECRET_ACCESS_KEY", scoped["secret_key"], secret=True, scope="RUN_TIME"),
        keep("BILLING_ENABLED", lambda: env("BILLING_ENABLED", "false", scope="RUN_TIME")),
        # Search engines stay out until the real domain is live (D62): set to "true" in App Platform, then redeploy.
        keep("SITE_INDEXABLE", lambda: env("SITE_INDEXABLE", "false")),
        keep("EMAIL_FROM", lambda: env("EMAIL_FROM", f"Musclit <hello@{domain}>" if domain else "Musclit <onboarding@resend.dev>", scope="RUN_TIME")),
    ]
    # optional keys added later by hand in App Platform (Resend, Stripe, Claude) are carried over untouched
    for k in ("RESEND_API_KEY", "STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET", "NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY", "STRIPE_PUBLISHABLE_KEY", "STRIPE_TAX", "STRIPE_PORTAL_CONFIGURATION", "ADMIN_EMAILS", "REFUND_EMAIL",
              "MUSCLIT_ANTHROPIC_API_KEY", "ALERT_EMAIL"):
        if k in old:
            envs.append(old[k])
    return {
        "name": APP, "region": APP_REGION,
        "envs": envs,
        "services": [{
            "name": "web", "git": git, "source_dir": "/", "dockerfile_path": "apps/web/Dockerfile", "http_port": 3000,
            "instance_size_slug": "apps-s-1vcpu-1gb", "instance_count": 1,
            "health_check": {"http_path": "/api/health", "initial_delay_seconds": 30, "period_seconds": 15, "timeout_seconds": 5, "failure_threshold": 6},
            "routes": [{"path": "/"}],
        }],
        "workers": [{
            "name": "worker", "git": git, "source_dir": "/", "dockerfile_path": "services/worker/Dockerfile",
            "instance_size_slug": "apps-s-1vcpu-2gb", "instance_count": 1,
        }],
        "databases": [
            {"name": "pg", "engine": "PG", "production": True, "cluster_name": PG},
            {"name": "valkey", "engine": "VALKEY", "production": True, "cluster_name": VALKEY},
        ],
        # The real domain (DNS hosted in DigitalOcean, zone in the Musclit project): App Platform adds the records and
        # the HTTPS certificate. PRIMARY makes ${APP_URL} the domain; www redirects to it (apps/web next.config.ts).
        **({"domains": [{"domain": domain, "type": "PRIMARY", "zone": domain},
                        {"domain": f"www.{domain}", "type": "ALIAS", "zone": domain}]} if domain else {}),
    }


def find_app():
    for a in api("GET", "/apps?per_page=200").get("apps") or []:
        if a["spec"]["name"] == APP:
            return a
    return None


def wait_deploy(app_id, dep_id):
    for _ in range(120):
        d = api("GET", f"/apps/{app_id}/deployments/{dep_id}")["deployment"]
        phase = d["phase"]
        done = sum(1 for s in d.get("progress", {}).get("steps", []) if s.get("status") == "SUCCESS")
        log(f"deployment {phase} ({done} steps done)")
        if phase == "ACTIVE":
            return d
        if phase in ("CANCELED", "SUPERSEDED"):
            # App Platform starts its own deployment when the spec changes or a domain becomes ready; follow the newest.
            newer = [x for x in api("GET", f"/apps/{app_id}/deployments?per_page=5")["deployments"]
                     if x["created_at"] > d["created_at"] and x["phase"] not in ("CANCELED", "SUPERSEDED")]
            if newer:
                dep_id = newer[0]["id"]
                log(f"deployment {phase}: following the newer one ({newer[0].get('cause', '')})")
                continue
        if phase in ("ERROR", "CANCELED", "SUPERSEDED"):
            for comp in ("web", "worker"):
                logs = api("GET", f"/apps/{app_id}/deployments/{dep_id}/components/{comp}/logs?type=BUILD&follow=false", ok=(200, 400, 404))
                if logs.get("historic_urls"):
                    print(f"--- {comp} build log: {logs['historic_urls'][0]}")
            raise SystemExit(f"deployment {phase}")
        time.sleep(20)
    raise SystemExit("deployment timed out")


def firewall(db_id, app_id):
    rules = api("GET", f"/databases/{db_id}/firewall").get("rules") or []
    if any(r["type"] == "app" and r["value"] == app_id for r in rules):
        return
    api("PUT", f"/databases/{db_id}/firewall", {"rules": [{"type": "app", "value": app_id}]})
    log("database firewall: only the app may connect")


def preflight():
    """Fail fast on what would break the cloud build ten minutes in: a pnpm lockfile out of step with a package.json
    (services/worker/cards is part of the pnpm workspace, so npm installs there need `pnpm install --lockfile-only`)."""
    root = Path(__file__).resolve().parents[2]
    r = subprocess.run(["pnpm", "install", "--frozen-lockfile", "--lockfile-only"], cwd=root, capture_output=True, text=True)
    if r.returncode != 0:
        raise SystemExit("pnpm-lock.yaml is out of date: run `pnpm install --lockfile-only`, commit, and deploy again.\n"
                         + (r.stdout + r.stderr)[-600:])


def main():
    preflight()
    a = argparse.ArgumentParser()
    a.add_argument("--branch", default="claude/wizardly-davinci-w4anlx")
    a.add_argument("--domain", default="musclit.com", help="public domain (its DNS zone must be in DigitalOcean); '' for none")
    args = a.parse_args()
    proj = project()
    log(f"project {proj['name']} ({proj['id']})")
    pg = database(PG, "pg", "16", proj["id"])
    vk = database(VALKEY, "valkey", "8", proj["id"])
    existing = find_app()
    bucket, scoped = spaces(proj["id"], existing)
    pg, vk = wait_online(pg["id"], PG), wait_online(vk["id"], VALKEY)
    spec = app_spec(args.branch, bucket, scoped, existing, args.domain or None)
    if existing:
        log("updating the app")
        app = api("PUT", f"/apps/{existing['id']}", {"spec": spec})["app"]
        dep = api("POST", f"/apps/{app['id']}/deployments", {"force_build": True})["deployment"]
    else:
        log("creating the app")
        app = api("POST", "/apps", {"spec": spec, "project_id": proj["id"]})["app"]
        for _ in range(30):
            app = api("GET", f"/apps/{app['id']}")["app"]
            dep_id = (app.get("in_progress_deployment") or app.get("active_deployment") or {}).get("id")
            if dep_id:
                break
            time.sleep(5)
        dep = {"id": dep_id}
    wait_deploy(app["id"], dep["id"])
    app = api("GET", f"/apps/{app['id']}")["app"]
    url = app.get("live_url") or app.get("default_ingress")
    for d in (pg, vk):
        firewall(d["id"], app["id"])
    origins = sorted({u for u in (url, app.get("default_ingress"), *([f"https://{args.domain}", f"https://www.{args.domain}"] if args.domain else [])) if u})
    if set_cors(bucket, origins):
        log(f"bucket CORS set for {', '.join(origins)}")
    log(f"live: {url}")
    print(json.dumps({"app_id": app["id"], "url": url, "bucket": bucket, "project_id": proj["id"]}))


if __name__ == "__main__":
    sys.exit(main())
