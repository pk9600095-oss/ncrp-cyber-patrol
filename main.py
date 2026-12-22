import io
import json
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict
import pandas as pd
from fastapi import FastAPI, File, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, HTMLResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from pydantic import BaseModel

from app.classification import classify_site
from app.config import ROOT_DIR, load_config, load_scoring_rules, save_scoring_rules
from app.database import get_conn, init_db
from app.domain_intel import lookup_domain
from app.extraction import extract_indicators
from app.ingestion import ingest_file
from app.monitoring import run_monitoring_pass
from app.notices import generate_notice_files
from app.payment_scoring import score_evidence
from app.sample_data import generate_sample_csv
from app.site_analysis import analyze_url_playwright

app = FastAPI(title="NCRP Cyber Patrol Workbench")
init_db()

(ROOT_DIR / "static").mkdir(exist_ok=True)
(ROOT_DIR / "evidence").mkdir(exist_ok=True)
app.mount("/static", StaticFiles(directory=str(ROOT_DIR / "static")), name="static")
app.mount("/evidence", StaticFiles(directory=str(ROOT_DIR / "evidence")), name="evidence")
templates = Jinja2Templates(directory=str(ROOT_DIR / "templates"))


class VerificationPayload(BaseModel):
    status: str
    category: str
    verified_by: str
    remarks: str = ""
    supporting_evidence: str = ""


class NoticePayload(BaseModel):
    evidence_id: str
    custom_template: str | None = None


@app.get("/", response_class=HTMLResponse)
def home(request: Request):
    return templates.TemplateResponse("index.html", {"request": request})


@app.get("/api/health")
def health():
    return {"status": "ok", "config": load_config()}


@app.get("/api/sample-csv")
def download_sample_csv():
    path = generate_sample_csv()
    return FileResponse(str(path), filename="sample_ncrp_complaints.csv", media_type="text/csv")


@app.post("/api/ingest")
async def upload_complaints(file: UploadFile = File(...)):
    tmp = ROOT_DIR / "data" / f"upload_{uuid.uuid4().hex[:8]}_{file.filename}"
    tmp.parent.mkdir(parents=True, exist_ok=True)
    tmp.write_bytes(await file.read())
    try:
        return ingest_file(tmp, file.filename or "upload.csv")
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    finally:
        if tmp.exists():
            tmp.unlink()


@app.get("/api/complaints")
def list_complaints():
    conn = get_conn()
    rows = [dict(r) for r in conn.execute("SELECT * FROM complaints ORDER BY ingested_at DESC").fetchall()]
    quarantine = [dict(r) for r in conn.execute("SELECT * FROM quarantine ORDER BY id DESC").fetchall()]
    conn.close()
    return {"complaints": rows, "quarantine": quarantine}


@app.post("/api/extract")
def run_extraction(use_ollama: bool = True):
    conn = get_conn()
    complaints = conn.execute("SELECT complaint_id, crime_info FROM complaints").fetchall()
    conn.execute("DELETE FROM indicators")
    now = datetime.now(timezone.utc).isoformat()
    total = 0
    for c in complaints:
        items = extract_indicators(c["crime_info"], c["complaint_id"], use_ollama=use_ollama)
        for item in items:
            conn.execute(
                """
                INSERT INTO indicators (complaint_id, type, raw_value, normalized_value, confidence, source_stage, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (item["complaint_id"], item["type"], item["raw_value"], item["normalized_value"], item["confidence"], item["source_stage"], now),
            )
            total += 1
    conn.commit()
    conn.close()
    return {"extracted": total}


@app.get("/api/indicators")
def list_indicators(indicator_type: str | None = None):
    conn = get_conn()
    if indicator_type:
        rows = [dict(r) for r in conn.execute("SELECT * FROM indicators WHERE type = ? ORDER BY id DESC", (indicator_type,)).fetchall()]
    else:
        rows = [dict(r) for r in conn.execute("SELECT * FROM indicators ORDER BY id DESC").fetchall()]
    conn.close()
    return {"indicators": rows}


@app.post("/api/sites/analyze")
def analyze_site(payload: Dict[str, Any]):
    url = str(payload.get("url", "")).strip()
    cid = str(payload.get("complaint_id", "")).strip()
    if not url.startswith(("http://", "https://")):
        raise HTTPException(status_code=400, detail="URL must start with http:// or https://")
    rec = analyze_url_playwright(url, cid)
    intel = lookup_domain(rec["domain"])
    cls = classify_site(rec["original_url"], rec["domain"], rec["visible_text"])
    scoring = score_evidence(rec, intel)
    conn = get_conn()
    conn.execute(
        "UPDATE evidence_ledger SET payment_methods_json=?, ai_category=?, ai_confidence=?, ai_rationale=? WHERE id=?",
        (json.dumps(scoring["payment_methods"]), cls["category"], cls["confidence"], cls["rationale"], rec["id"]),
    )
    conn.commit()
    conn.close()
    return {"evidence": rec, "domain_intel": intel, "classification": cls, "scoring": scoring}


@app.get("/api/scoring-rules")
def get_rules():
    return load_scoring_rules()


@app.put("/api/scoring-rules")
def update_rules(payload: Dict[str, Any]):
    save_scoring_rules(payload)
    return {"saved": True, "rules": payload}


@app.post("/api/sites/{evidence_id}/verify")
def verify_site(evidence_id: str, payload: VerificationPayload):
    if not payload.verified_by.strip():
        raise HTTPException(status_code=400, detail="Verifier name is required.")
    now = datetime.now(timezone.utc).isoformat()
    conn = get_conn()
    conn.execute(
        """
        UPDATE evidence_ledger
        SET verification_status=?, verified_category=?, verified_by=?, verified_at=?,
            verification_remarks=?, supporting_evidence=?
        WHERE id=?
        """,
        (payload.status, payload.category, payload.verified_by, now, payload.remarks, payload.supporting_evidence, evidence_id),
    )
    conn.commit()
    conn.close()
    return {"evidence_id": evidence_id, "verified_at": now, "status": payload.status}


@app.post("/api/notices/generate")
def generate_notice(payload: NoticePayload):
    conn = get_conn()
    ev = conn.execute("SELECT * FROM evidence_ledger WHERE id=?", (payload.evidence_id,)).fetchone()
    if not ev:
        conn.close()
        raise HTTPException(status_code=404, detail="Evidence record not found.")
    ev_dict = dict(ev)
    intel = lookup_domain(ev_dict["domain"])
    scoring = score_evidence(ev_dict, intel)
    try:
        out = generate_notice_files(ev_dict, intel, scoring, payload.custom_template)
    except ValueError as exc:
        conn.close()
        raise HTTPException(status_code=400, detail=str(exc))
    conn.execute(
        "INSERT INTO notices (notice_id, evidence_id, domain, category, verified_by, docx_path, pdf_path, rendered_text, generated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        (out["notice_id"], payload.evidence_id, ev_dict["domain"], ev_dict.get("verified_category") or "", ev_dict.get("verified_by") or "", out["docx_path"], out["pdf_path"], out["rendered_text"], out["generated_at"]),
    )
    conn.commit()
    conn.close()
    return out


@app.post("/api/monitoring/run")
def run_monitoring():
    return {"alerts": run_monitoring_pass()}


@app.get("/api/export/csv")
def export_csv():
    conn = get_conn()
    df = pd.read_sql_query("SELECT id, domain, original_url, final_url, sha256_hash, ai_category, verification_status, verified_category, verified_by FROM evidence_ledger", conn)
    conn.close()
    buf = io.StringIO()
    df.to_csv(buf, index=False)
    buf.seek(0)
    return StreamingResponse(iter([buf.getvalue()]), media_type="text/csv", headers={"Content-Disposition": "attachment; filename=cyberpatrol_results.csv"})


@app.get("/api/export/xlsx")
def export_xlsx():
    conn = get_conn()
    buf = io.BytesIO()
    with pd.ExcelWriter(buf, engine="openpyxl") as writer:
        pd.read_sql_query("SELECT * FROM complaints", conn).to_excel(writer, sheet_name="Complaints", index=False)
        pd.read_sql_query("SELECT * FROM indicators", conn).to_excel(writer, sheet_name="Indicators", index=False)
        pd.read_sql_query("SELECT * FROM evidence_ledger", conn).to_excel(writer, sheet_name="Evidence", index=False)
        pd.read_sql_query("SELECT * FROM domain_intel", conn).to_excel(writer, sheet_name="Domains", index=False)
        pd.read_sql_query("SELECT * FROM monitoring_alerts", conn).to_excel(writer, sheet_name="Alerts", index=False)
    conn.close()
    buf.seek(0)
    return StreamingResponse(buf, media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", headers={"Content-Disposition": "attachment; filename=cyberpatrol_results.xlsx"})
