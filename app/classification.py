import json
from typing import Any, Dict
import requests
from .config import load_config

ALLOWED_CATEGORIES = [
    "phishing",
    "fake government",
    "fake banking",
    "fake investment",
    "fake loan",
    "fake job",
    "fake e-commerce",
    "fake customer care",
    "crypto scam",
    "benign",
]


def _heuristic_classify(text: str, domain: str) -> Dict[str, Any]:
    blob = f"{domain} {text}".lower()
    if any(k in blob for k in ("crypto", "usdt", "bitcoin", "airdrop", "forex")):
        return {"category": "crypto scam", "confidence": "high", "rationale": "Promotes cryptocurrency deposits or doubling schemes."}
    if any(k in blob for k in ("pm-kisan", "kisan", "uidai", "aadhaar", "court", "ecourt", "challan", "indiapost", "solar.subsidy")):
        return {"category": "fake government", "confidence": "high", "rationale": "Impersonates public government services, subsidies, or statutory portals."}
    if any(k in blob for k in ("sbi", "hdfc", "icici", "pnb", "kotak", "axis", "fastag", "kyc", "reward")):
        return {"category": "fake banking", "confidence": "high", "rationale": "Mimics Indian banking or KYC/reward redemption portals."}
    if any(k in blob for k in ("loan", "instant cash", "processing fee")):
        return {"category": "fake loan", "confidence": "medium", "rationale": "Solicits advance processing fees for instant loans."}
    if any(k in blob for k in ("task", "hotel review", "part-time", "job", "hr@")):
        return {"category": "fake job", "confidence": "high", "rationale": "Matches task-based part-time job recruitment fraud patterns."}
    if any(k in blob for k in ("helpline", "customer care", "refund")):
        return {"category": "fake customer care", "confidence": "medium", "rationale": "Advertises unverified refund or customer support numbers."}
    if any(k in blob for k in ("shop", "sale", "deal", "watch", "saree", "scooter")):
        return {"category": "fake e-commerce", "confidence": "medium", "rationale": "Presents discounted storefront collecting advance digital payments."}
    if any(k in blob for k in ("trade", "ipo", "invest", "stock")):
        return {"category": "fake investment", "confidence": "medium", "rationale": "Targets victims with high-return investment promises."}
    return {"category": "phishing", "confidence": "low", "rationale": "Suspicious credential or payment collection pattern; requires human review."}


def classify_site(url: str, domain: str, visible_text: str) -> Dict[str, Any]:
    cfg = load_config().get("ollama", {})
    if cfg.get("enabled", True):
        base_url = cfg.get("base_url", "http://127.0.0.1:11434").rstrip("/")
        model = cfg.get("model", "llama3.1")
        prompt = (
            f"Classify this reported website into ONE category from {ALLOWED_CATEGORIES}. "
            "Respond ONLY as JSON with keys: category, confidence (high/medium/low), rationale (1 sentence).\n"
            f"URL: {url}\nDOMAIN: {domain}\nTEXT: {(visible_text or '')[:1500]}"
        )
        try:
            resp = requests.post(
                f"{base_url}/api/generate",
                json={"model": model, "prompt": prompt, "stream": False, "format": "json"},
                timeout=cfg.get("timeout_seconds", 10),
            )
            if resp.status_code == 200:
                parsed = json.loads(resp.json().get("response", "{}"))
                cat = str(parsed.get("category", "")).lower().strip()
                if cat in ALLOWED_CATEGORIES:
                    return {
                        "category": cat,
                        "confidence": str(parsed.get("confidence", "medium")).lower(),
                        "rationale": str(parsed.get("rationale", "Recommended by local Ollama model.")),
                        "source": f"ollama:{model}",
                    }
        except Exception:
            pass

    fallback = _heuristic_classify(visible_text, domain)
    fallback["source"] = "offline-heuristic"
    return fallback
