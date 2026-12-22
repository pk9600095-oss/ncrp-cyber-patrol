import re
from typing import Any, Dict, List
from .config import load_scoring_rules

PAYMENT_PATTERNS = {
    "UPI": r"\bupi\b|@[a-z]*ybl|@okaxis|@okicici|@okhdfcbank|@oksbi|@ibl|@axl|@paytm",
    "UPI QR": r"qr\s*code|scan\s*(?:and|&)\s*pay|upi\s*qr",
    "Bank Transfer": r"bank\s*transfer|account\s*(?:number|no)|ifsc",
    "IMPS/NEFT/RTGS": r"\b(imps|neft|rtgs)\b",
    "Card": r"card\s*number|cvv|debit\s*card|credit\s*card|expiry\s*date",
    "Net Banking": r"net\s*banking|internet\s*banking|online\s*banking",
    "Payment Gateway": r"razorpay|cashfree|stripe|billdesk|ccavenue|payu",
    "Wallet": r"paytm\s*wallet|phonepe\s*wallet|mobikwik|amazon\s*pay",
    "Crypto": r"\b(usdt|btc|bitcoin|eth|ethereum|crypto|trc20|erc20|binance)\b",
    "Gift Cards": r"gift\s*card|google\s*play\s*code|itunes\s*card|amazon\s*voucher",
    "Payment Links": r"rzp\.io|razorpay\.me|paytm\.me|cashfree\.com/pay|pay\.stripe\.com",
}


def detect_payment_methods(text: str) -> List[str]:
    lower = (text or "").lower()
    return [label for label, pattern in PAYMENT_PATTERNS.items() if re.search(pattern, lower, re.IGNORECASE)]


def score_evidence(evidence: Dict[str, Any], domain_intel: Dict[str, Any] | None = None) -> Dict[str, Any]:
    cfg = load_scoring_rules()
    rules = cfg.get("rules", [])
    cap_share = float(cfg.get("max_category_share", 0.30))
    thresholds = cfg.get("thresholds", {"low_max": 24, "medium_max": 49, "high_max": 74})

    text = f"{evidence.get('original_url', '')} {evidence.get('final_url', '')} {evidence.get('visible_text', '')}".lower()
    domain = (evidence.get("domain") or "").lower()
    payments = detect_payment_methods(text)
    d = domain_intel or {}

    rule_hits = {
        "domain_new_registration": "2026-12" in str(d.get("creation_date", "")) or "2026-11" in str(d.get("creation_date", "")),
        "domain_suspicious_tld": any(domain.endswith(t) for t in (".xyz", ".top", ".click", ".tk", ".vip", ".online", ".shop")),
        "domain_brand_typosquat": any(k in domain for k in ("sbi", "hdfc", "icici", "pnb", "kotak", "axis", "rbi", "kyc", "fastag", "challan", "kisan", "uidai", "indiapost", "lic")),
        "domain_privacy_or_no_abuse": str(d.get("abuse_contact", "unavailable")).lower() in ("unavailable", "", "redacted"),
        "content_login_form": bool(evidence.get("has_login")),
        "content_urgency_lure": any(k in text for k in ("urgent", "suspend", "blocked", "expire", "penalty", "immediately", "verify now")),
        "content_contact_mismatch": bool(evidence.get("has_contact")) and any(k in text for k in ("whatsapp", "telegram", "t.me", "wa.me")),
        "content_cloned_branding": any(k in text for k in ("rbi", "reserve bank", "ministry", "police", "state bank", "income tax", "india post", "uidai")),
        "payment_upi_direct": "UPI" in payments or "UPI QR" in payments,
        "payment_crypto_wallet": "Crypto" in payments,
        "payment_gift_card": "Gift Cards" in payments,
        "payment_external_gateway": any(p in payments for p in ("Payment Links", "Payment Gateway", "Card", "Bank Transfer", "IMPS/NEFT/RTGS")),
        "intel_ssl_invalid": any(k in str(d.get("ssl_issuer", "")).lower() for k in ("unavailable", "self-signed", "expired")),
        "intel_blacklist_hit": bool(d.get("blacklist_hit")),
        "intel_redirect_chain": evidence.get("original_url", "") != evidence.get("final_url", ""),
        "intel_bulletproof_hosting": str(d.get("mx_records", "unavailable")).lower() == "unavailable",
    }

    total_possible_raw = sum(float(r.get("weight", 0)) for r in rules) or 1.0
    cat_cap = total_possible_raw * cap_share
    cat_totals: Dict[str, float] = {}
    reasons: List[Dict[str, Any]] = []

    for r in rules:
        rid = r.get("id")
        if rule_hits.get(rid):
            cat = r.get("category", "content")
            w = float(r.get("weight", 0))
            cat_totals[cat] = cat_totals.get(cat, 0.0) + w
            reasons.append({"id": rid, "name": r.get("name"), "category": cat, "weight": w, "description": r.get("description")})

    capped_breakdown = {cat: min(val, cat_cap) for cat, val in cat_totals.items()}
    weighted_score = sum(capped_breakdown.values())
    max_capped_total = sum(min(sum(float(r.get("weight", 0)) for r in rules if r.get("category") == c), cat_cap) for c in ("domain", "content", "payment", "intelligence")) or 1.0
    percentage = round(min(100.0, (weighted_score / max_capped_total) * 100.0), 1)

    if percentage >= thresholds.get("critical_min", 75):
        level = "Critical"
    elif percentage > thresholds.get("medium_max", 49):
        level = "High"
    elif percentage > thresholds.get("low_max", 24):
        level = "Medium"
    else:
        level = "Low"

    return {
        "payment_methods": payments,
        "red_flags_triggered": len(reasons),
        "applicable_criteria": len(rules),
        "weighted_score": round(weighted_score, 1),
        "red_flag_percentage": percentage,
        "risk_level": level,
        "category_cap": round(cat_cap, 1),
        "category_totals_raw": cat_totals,
        "category_totals_capped": capped_breakdown,
        "reasons": reasons,
    }
