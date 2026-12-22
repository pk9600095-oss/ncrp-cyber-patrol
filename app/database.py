import sqlite3
from pathlib import Path
from .config import ROOT_DIR, load_config


def get_db_path() -> Path:
    cfg = load_config()
    rel = cfg.get("app", {}).get("database_path", "data/cyberpatrol.db")
    path = ROOT_DIR / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    return path


def get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(str(get_db_path()), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    conn = get_conn()
    cur = conn.cursor()
    cur.executescript(
        """
        CREATE TABLE IF NOT EXISTS complaints (
            complaint_id TEXT PRIMARY KEY,
            acknowledgement_no TEXT,
            state TEXT,
            category TEXT,
            sub_category TEXT,
            crime_info TEXT,
            raw_json TEXT,
            ingested_at TEXT
        );

        CREATE TABLE IF NOT EXISTS quarantine (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            source_file TEXT,
            row_number INTEGER,
            reason TEXT,
            raw_json TEXT,
            quarantined_at TEXT
        );

        CREATE TABLE IF NOT EXISTS indicators (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            complaint_id TEXT,
            type TEXT,
            raw_value TEXT,
            normalized_value TEXT,
            confidence TEXT,
            source_stage TEXT,
            created_at TEXT
        );

        CREATE TABLE IF NOT EXISTS evidence_ledger (
            id TEXT PRIMARY KEY,
            complaint_id TEXT,
            original_url TEXT,
            final_url TEXT,
            domain TEXT,
            http_status INTEGER,
            captured_at TEXT,
            screenshot_path TEXT,
            sha256_hash TEXT,
            visible_text TEXT,
            has_form INTEGER,
            has_login INTEGER,
            has_payment INTEGER,
            has_contact INTEGER,
            failure_reason TEXT,
            payment_methods_json TEXT,
            ai_category TEXT,
            ai_confidence TEXT,
            ai_rationale TEXT,
            verification_status TEXT DEFAULT 'pending',
            verified_category TEXT,
            verified_by TEXT,
            verified_at TEXT,
            verification_remarks TEXT,
            supporting_evidence TEXT
        );

        CREATE TABLE IF NOT EXISTS domain_intel (
            domain TEXT PRIMARY KEY,
            registrar TEXT,
            creation_date TEXT,
            expiry_date TEXT,
            domain_status TEXT,
            abuse_contact TEXT,
            nameservers TEXT,
            mx_records TEXT,
            resolved_ip TEXT,
            hosting_org TEXT,
            asn TEXT,
            ssl_issuer TEXT,
            ssl_validity TEXT,
            blacklist_hit INTEGER DEFAULT 0,
            lookup_source TEXT,
            cached_at TEXT
        );

        CREATE TABLE IF NOT EXISTS monitoring_alerts (
            id TEXT PRIMARY KEY,
            domain TEXT,
            change_type TEXT,
            previous_value TEXT,
            new_value TEXT,
            severity TEXT,
            detected_at TEXT
        );

        CREATE TABLE IF NOT EXISTS notices (
            notice_id TEXT PRIMARY KEY,
            evidence_id TEXT,
            domain TEXT,
            category TEXT,
            verified_by TEXT,
            docx_path TEXT,
            pdf_path TEXT,
            rendered_text TEXT,
            generated_at TEXT
        );
        """
    )
    conn.commit()
    conn.close()
