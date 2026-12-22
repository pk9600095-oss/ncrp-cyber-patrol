import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict
from docx import Document
from jinja2 import Environment, FileSystemLoader, select_autoescape
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
from .config import ROOT_DIR, load_config

JUSTIFICATIONS = {
    "phishing": "The resource deploys deceptive interfaces designed to harvest sensitive user credentials, banking OTPs, or payment details through impersonation.",
    "fake government": "The resource unlawfully impersonates an official Government of India / State Government portal, scheme, or statutory service to defraud citizens.",
    "fake banking": "The resource impersonates a regulated banking/financial institution claiming KYC expiry, reward redemption, or account suspension to capture victim funds.",
    "fake investment": "The resource promotes fraudulent high-return investment schemes soliciting unauthorized deposits via UPI or cryptocurrency rails.",
    "fake loan": "The resource operates an unlicensed fake loan portal extracting advance processing or verification fees from applicants.",
    "fake job": "The resource lures victims with deceptive work-from-home or rating task offers requiring escalating prepaid deposits.",
    "fake e-commerce": "The resource mimics a legitimate retail storefront collecting advance digital payments without delivering goods.",
    "fake customer care": "The resource publishes fraudulent customer-support contact points diverting victims into unauthorized payment transfers.",
    "crypto scam": "The resource solicits cryptocurrency deposits under false promises of guaranteed yield, doubling, or token airdrops.",
    "benign": "Marked benign following human review; no unlawful takedown justification applies.",
}


def generate_notice_files(evidence: Dict[str, Any], domain_intel: Dict[str, Any], risk: Dict[str, Any], custom_template: str | None = None) -> Dict[str, Any]:
    if evidence.get("verification_status") not in ("accepted", "modified"):
        raise ValueError("Mandatory human verification is required before generating a Section 79(3)(b) notice.")

    cfg = load_config()
    notices_cfg = cfg.get("notices", {})
    out_dir = ROOT_DIR / cfg.get("app", {}).get("exports_dir", "data/exports")
    out_dir.mkdir(parents=True, exist_ok=True)

    category = evidence.get("verified_category") or evidence.get("ai_category") or "phishing"
    notice_id = f"SEC79-{uuid.uuid4().hex[:8].upper()}"
    now = datetime.now(timezone.utc).isoformat()

    ctx = {
        "notice_id": notice_id,
        "generated_at": now,
        "issuing_agency": notices_cfg.get("issuing_agency", "Cyber Crime Investigation Cell"),
        "legal_section": notices_cfg.get("legal_section", "Section 79(3)(b) of the Information Technology Act, 2000"),
        "compliance_hours": notices_cfg.get("compliance_hours", 36),
        "domain": evidence.get("domain", ""),
        "registrar": domain_intel.get("registrar", "unavailable"),
        "abuse_contact": domain_intel.get("abuse_contact", "unavailable"),
        "original_url": evidence.get("original_url", ""),
        "final_url": evidence.get("final_url", ""),
        "category": category,
        "captured_at": evidence.get("captured_at", ""),
        "evidence_hash": evidence.get("sha256_hash", ""),
        "risk_score": risk.get("red_flag_percentage", 0),
        "risk_level": risk.get("risk_level", "Medium"),
        "complaint_id": evidence.get("complaint_id", ""),
        "justification": JUSTIFICATIONS.get(category, JUSTIFICATIONS["phishing"]),
        "verified_by": evidence.get("verified_by", ""),
        "verified_at": evidence.get("verified_at", ""),
        "decision": evidence.get("verification_status", ""),
        "remarks": evidence.get("verification_remarks", ""),
        "supporting_evidence": evidence.get("supporting_evidence", ""),
    }

    env = Environment(loader=FileSystemLoader(str(ROOT_DIR / "templates")), autoescape=select_autoescape(["html", "xml"]))
    tpl = env.from_string(custom_template) if custom_template else env.get_template("notice_79_3_b.j2")
    rendered = tpl.render(**ctx)

    docx_path = out_dir / f"{notice_id}.docx"
    doc = Document()
    doc.add_heading(f"Notice Under {ctx['legal_section']}", level=1)
    for line in rendered.splitlines():
        doc.add_paragraph(line)
    doc.save(str(docx_path))

    pdf_path = out_dir / f"{notice_id}.pdf"
    c = canvas.Canvas(str(pdf_path), pagesize=A4)
    width, height = A4
    y = height - 42
    c.setFont("Helvetica", 9)
    for line in rendered.splitlines():
        if y < 48:
            c.showPage()
            c.setFont("Helvetica", 9)
            y = height - 42
        c.drawString(42, y, line[:105])
        y -= 13
    c.save()

    return {
        "notice_id": notice_id,
        "rendered_text": rendered,
        "docx_path": str(docx_path),
        "pdf_path": str(pdf_path),
        "generated_at": now,
    }
