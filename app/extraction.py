import json
import re
from typing import Any, Dict, List, Set, Tuple
from urllib.parse import urlparse
from .config import load_config

PAYMENT_HOSTS = ("rzp.io", "razorpay.me", "paytm.me", "cashfree.com", "pay.stripe.com", "phonepe.com", "paypal.me")
SOCIAL_HOSTS = ("instagram.com", "facebook.com", "fb.com", "t.me", "telegram.me", "wa.me", "api.whatsapp.com", "x.com", "twitter.com", "youtube.com")

RE_URL = re.compile(r"https?://[^\s,;'\"<>)\]]+", re.IGNORECASE)
RE_EMAIL = re.compile(r"\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b")
RE_UPI = re.compile(r"\b[a-zA-Z0-9._-]{2,64}@(ybl|ibl|axl|okaxis|okicici|okhdfcbank|oksbi|paytm|icici|upi|apl|kotak|sbi|fbl|postbank)\b", re.IGNORECASE)
RE_PHONE = re.compile(r"(?:\+91[\s-]?)?[6-9]\d{9}\b")
RE_TG_LINK = re.compile(r"(?:https?://)?(?:t\.me|telegram\.me)/([a-zA-Z0-9_]{4,32})", re.IGNORECASE)
RE_WA_LINK = re.compile(r"https?://(?:wa\.me/\d+|api\.whatsapp\.com/send\?phone=\d+)", re.IGNORECASE)
RE_IG_URL = re.compile(r"https?://(?:www\.)?instagram\.com/([a-zA-Z0-9_.]+)", re.IGNORECASE)
RE_FB_URL = re.compile(r"https?://(?:www\.)?(?:facebook\.com|fb\.com)/([a-zA-Z0-9_.]+)", re.IGNORECASE)
RE_AT_HANDLE = re.compile(r"(?<![a-zA-Z0-9._%+-])@([a-zA-Z][a-zA-Z0-9_.]{3,30})")
RE_DOMAIN = re.compile(r"\b([a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)*\.(?:xyz|top|click|tk|vip|online|shop|in|co\.in|com|org|net|info))\b", re.IGNORECASE)


def _clean_url(url: str) -> str:
    return url.rstrip(".,;:!?)")


def _extract_host(url: str) -> str:
    try:
        host = urlparse(url).hostname or ""
        return host.lower().removeprefix("www.")
    except Exception:
        return ""


def _add(out: List[Dict[str, Any]], seen: Set[Tuple[str, str]], cid: str, itype: str, raw: str, norm: str, confidence: str, stage: str) -> None:
    key = (itype, norm.lower())
    if key in seen or not norm:
        return
    seen.add(key)
    out.append({
        "complaint_id": cid,
        "type": itype,
        "raw_value": raw,
        "normalized_value": norm,
        "confidence": confidence,
        "source_stage": stage,
    })


def stage1_regex(text: str, complaint_id: str) -> List[Dict[str, Any]]:
    out: List[Dict[str, Any]] = []
    seen: Set[Tuple[str, str]] = set()
    lower_text = text.lower()

    for m in RE_URL.finditer(text):
        raw = _clean_url(m.group(0))
        host = _extract_host(raw)
        if any(p in host for p in PAYMENT_HOSTS):
            _add(out, seen, complaint_id, "payment_link", raw, raw.lower(), "high", "regex")
            continue
        if any(s in host for s in ("instagram.com", "facebook.com", "fb.com")):
            _add(out, seen, complaint_id, "social_url", raw, raw.lower(), "high", "regex")
            continue
        if host in ("t.me", "telegram.me"):
            continue
        _add(out, seen, complaint_id, "url", raw, raw.lower(), "high", "regex")
        if host and host not in ("wa.me", "api.whatsapp.com", "t.me", "telegram.me"):
            _add(out, seen, complaint_id, "domain", host, host, "high", "regex")

    for m in RE_WA_LINK.finditer(text):
        raw = _clean_url(m.group(0))
        _add(out, seen, complaint_id, "whatsapp", raw, raw.lower(), "high", "regex")

    for m in RE_IG_URL.finditer(text):
        handle = f"@{m.group(1).lower().rstrip('/')}"
        _add(out, seen, complaint_id, "instagram_handle", handle, handle, "high", "regex")

    for m in RE_FB_URL.finditer(text):
        prof = m.group(1).lower().rstrip("/")
        _add(out, seen, complaint_id, "facebook_profile", prof, prof, "high", "regex")

    for m in RE_TG_LINK.finditer(text):
        handle = f"@{m.group(1).lower()}"
        _add(out, seen, complaint_id, "telegram_username", handle, handle, "high", "regex")

    for m in RE_EMAIL.finditer(text):
        raw = m.group(0)
        _add(out, seen, complaint_id, "email", raw, raw.lower(), "high", "regex")
        domain = raw.split("@", 1)[1].lower()
        if domain not in ("gmail.com", "yahoo.com", "outlook.com", "hotmail.com"):
            _add(out, seen, complaint_id, "domain", domain, domain, "high", "regex")

    for m in RE_UPI.finditer(text):
        raw = m.group(0)
        _add(out, seen, complaint_id, "upi_id", raw, raw.lower(), "high", "regex")

    for m in RE_PHONE.finditer(text):
        raw = m.group(0).strip()
        # Skip numbers that are inside wa.me links
        start = max(0, m.start() - 12)
        if "wa.me/" in text[start:m.start()].lower() or "phone=" in text[start:m.start()].lower():
            continue
        _add(out, seen, complaint_id, "phone", raw, raw.lower(), "high", "regex")

    for m in RE_AT_HANDLE.finditer(text):
        handle = f"@{m.group(1).lower()}"
        prefix = text[max(0, m.start() - 40):m.start()].lower()
        if "razorpay.me/" in prefix or (any(k in prefix for k in ("upi", "pay")) and handle in lower_text):
            continue
        if "instagram" in prefix or "ig " in prefix or "reel" in prefix:
            _add(out, seen, complaint_id, "instagram_handle", handle, handle, "high", "regex")
        elif "telegram" in prefix or "tg " in prefix or "bot " in prefix:
            _add(out, seen, complaint_id, "telegram_username", handle, handle, "high", "regex")
        else:
            if not any(item["normalized_value"] == handle for item in out):
                _add(out, seen, complaint_id, "telegram_username", handle, handle, "medium", "regex")

    for m in RE_DOMAIN.finditer(text):
        dom = m.group(1).lower()
        if dom not in PAYMENT_HOSTS and not any(s in dom for s in SOCIAL_HOSTS):
            _add(out, seen, complaint_id, "domain", dom, dom, "high", "regex")

    return out


def stage2_ollama(text: str, complaint_id: str) -> List[Dict[str, Any]]:
    import requests  # lazy import so offline regex test works without third-party deps
    cfg = load_config().get("ollama", {})
    if not cfg.get("enabled", True):
        return []
    base_url = cfg.get("base_url", "http://127.0.0.1:11434").rstrip("/")
    model = cfg.get("model", "llama3.1")
    timeout = cfg.get("timeout_seconds", 10)
    prompt = (
        "Extract cybercrime indicators missed by regex from this complaint text. "
        "Return ONLY valid JSON array of objects with keys: type, value, confidence. "
        "Allowed types: url, domain, social_url, instagram_handle, facebook_profile, telegram_username, whatsapp, email, phone, upi_id, payment_link.\n\n"
        f"TEXT:\n{text}"
    )
    try:
        resp = requests.post(
            f"{base_url}/api/generate",
            json={"model": model, "prompt": prompt, "stream": False, "format": "json"},
            timeout=timeout,
        )
        if resp.status_code != 200:
            return []
        payload = resp.json().get("response", "[]")
        parsed = json.loads(payload)
        items = parsed if isinstance(parsed, list) else parsed.get("indicators", [])
        results = []
        for item in items:
            if isinstance(item, dict) and item.get("type") and item.get("value"):
                results.append({
                    "complaint_id": complaint_id,
                    "type": str(item["type"]).strip().lower(),
                    "raw_value": str(item["value"]).strip(),
                    "normalized_value": str(item["value"]).strip().lower(),
                    "confidence": str(item.get("confidence", "medium")).lower(),
                    "source_stage": "ollama",
                })
        return results
    except Exception:
        return []


def extract_indicators(text: str, complaint_id: str = "", use_ollama: bool = True) -> List[Dict[str, Any]]:
    results = stage1_regex(text or "", complaint_id)
    seen = {(r["type"], r["normalized_value"]) for r in results}
    if use_ollama:
        for extra in stage2_ollama(text or "", complaint_id):
            key = (extra["type"], extra["normalized_value"])
            if key not in seen:
                seen.add(key)
                results.append(extra)
    return results
