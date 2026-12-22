import hashlib
import json
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict
from urllib.parse import urlparse
from .config import ROOT_DIR, load_config
from .database import get_conn

FAILURE_CLASSIFIERS = {
    "dns": "DNS failure",
    "err_name_not_resolved": "DNS failure",
    "timeout": "timeout",
    "timed out": "timeout",
    "403": "access denied",
    "401": "login required",
    "captcha": "captcha",
    "geo": "geo-blocked",
    "suspend": "suspended",
    "private": "private",
    "expired": "domain expired",
}


def classify_failure(err_msg: str) -> str:
    lower = err_msg.lower()
    for needle, label in FAILURE_CLASSIFIERS.items():
        if needle in lower:
            return label
    return "unavailable"


def detect_page_signals(text: str, html: str = "") -> Dict[str, bool]:
    blob = f"{text}\n{html}".lower()
    return {
        "has_form": "<form" in blob or "submit" in blob,
        "has_login": any(k in blob for k in ("password", "otp", "sign in", "login", "mpin", "pin")),
        "has_payment": any(k in blob for k in ("upi", "pay now", "qr code", "imps", "neft", "rtgs", "card number", "cvv", "usdt", "gift card", "razorpay", "paytm")),
        "has_contact": any(k in blob for k in ("whatsapp", "telegram", "helpline", "support@", "+91", "customer care")),
    }


def analyze_url_playwright(url: str, complaint_id: str = "") -> Dict[str, Any]:
    cfg = load_config()
    pw_cfg = cfg.get("playwright", {})
    evidence_dir = ROOT_DIR / cfg.get("app", {}).get("evidence_dir", "evidence")
    evidence_dir.mkdir(parents=True, exist_ok=True)
    parsed = urlparse(url)
    domain = (parsed.hostname or "").lower().removeprefix("www.")
    ev_id = f"EV-{uuid.uuid4().hex[:8].upper()}"
    now = datetime.now(timezone.utc).isoformat()
    shot_name = f"{ev_id}.png"
    shot_path = evidence_dir / shot_name

    if not cfg.get("app", {}).get("allow_live_network_lookups", False):
        placeholder = f"OFFLINE CAPTURE PENDING\nURL: {url}\nTIMESTAMP: {now}\n".encode("utf-8")
        shot_path.write_bytes(placeholder)
        sha = hashlib.sha256(placeholder).hexdigest()
        return {
            "id": ev_id,
            "complaint_id": complaint_id,
            "original_url": url,
            "final_url": url,
            "domain": domain,
            "http_status": 0,
            "captured_at": now,
            "screenshot_path": f"evidence/{shot_name}",
            "sha256_hash": sha,
            "visible_text": "",
            "has_form": 0,
            "has_login": 0,
            "has_payment": 0,
            "has_contact": 0,
            "failure_reason": "unavailable",
        }

    try:
        from playwright.sync_api import sync_playwright

        with sync_playwright() as p:
            browser = p.chromium.launch(headless=pw_cfg.get("headless", True))
            page = browser.new_page(viewport={
                "width": pw_cfg.get("viewport_width", 1280),
                "height": pw_cfg.get("viewport_height", 800),
            })
            resp = page.goto(url, timeout=pw_cfg.get("timeout_ms", 15000), wait_until="domcontentloaded")
            final_url = page.url
            status = resp.status if resp else 0
            text = page.inner_text("body")[:10000]
            html = page.content()[:20000]
            page.screenshot(path=str(shot_path), full_page=False)
            browser.close()

        sha = hashlib.sha256(shot_path.read_bytes()).hexdigest()
        signals = detect_page_signals(text, html)
        failure = ""
        if status == 403:
            failure = "access denied"
        elif status == 401:
            failure = "login required"
        elif "captcha" in text.lower():
            failure = "captcha"
        elif "suspended" in text.lower():
            failure = "suspended"

        record = {
            "id": ev_id,
            "complaint_id": complaint_id,
            "original_url": url,
            "final_url": final_url,
            "domain": domain,
            "http_status": status,
            "captured_at": now,
            "screenshot_path": f"evidence/{shot_name}",
            "sha256_hash": sha,
            "visible_text": text,
            "has_form": int(signals["has_form"]),
            "has_login": int(signals["has_login"]),
            "has_payment": int(signals["has_payment"]),
            "has_contact": int(signals["has_contact"]),
            "failure_reason": failure,
        }
    except Exception as exc:
        err_bytes = f"CAPTURE FAILED: {url}\nREASON: {exc}\nUTC: {now}\n".encode("utf-8")
        shot_path.write_bytes(err_bytes)
        record = {
            "id": ev_id,
            "complaint_id": complaint_id,
            "original_url": url,
            "final_url": url,
            "domain": domain,
            "http_status": 0,
            "captured_at": now,
            "screenshot_path": f"evidence/{shot_name}",
            "sha256_hash": hashlib.sha256(err_bytes).hexdigest(),
            "visible_text": "",
            "has_form": 0,
            "has_login": 0,
            "has_payment": 0,
            "has_contact": 0,
            "failure_reason": classify_failure(str(exc)),
        }

    conn = get_conn()
    conn.execute(
        """
        INSERT OR REPLACE INTO evidence_ledger
        (id, complaint_id, original_url, final_url, domain, http_status, captured_at, screenshot_path,
         sha256_hash, visible_text, has_form, has_login, has_payment, has_contact, failure_reason, payment_methods_json)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            record["id"], record["complaint_id"], record["original_url"], record["final_url"],
            record["domain"], record["http_status"], record["captured_at"], record["screenshot_path"],
            record["sha256_hash"], record["visible_text"], record["has_form"], record["has_login"],
            record["has_payment"], record["has_contact"], record["failure_reason"], json.dumps([]),
        ),
    )
    conn.commit()
    conn.close()
    return record
