import json
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, Any, List
import pandas as pd
from .database import get_conn

INFO_COLUMN_CANDIDATES = [
    "crime additional information",
    "additional information",
    "complaint description",
    "description",
    "crime details",
    "remarks",
    "narrative",
]


def detect_columns(columns: List[str]) -> Dict[str, str | None]:
    lower_map = {str(c).strip().lower(): str(c) for c in columns}
    crime_col = None
    for cand in INFO_COLUMN_CANDIDATES:
        for lc, orig in lower_map.items():
            if cand in lc:
                crime_col = orig
                break
        if crime_col:
            break

    def find_any(keys: List[str]) -> str | None:
        for k in keys:
            for lc, orig in lower_map.items():
                if k in lc:
                    return orig
        return None

    return {
        "crime_info": crime_col,
        "acknowledgement_no": find_any(["acknowledgement", "ack no", "complaint id", "case id"]),
        "state": find_any(["state", "ut", "district"]),
        "category": find_any(["category"]),
        "sub_category": find_any(["sub category", "sub-category", "subcategory"]),
    }


def ingest_file(file_path: Path, filename: str) -> Dict[str, Any]:
    ext = filename.lower().split(".")[-1]
    if ext == "csv":
        df = pd.read_csv(file_path, dtype=str, keep_default_na=False)
    elif ext in ("xlsx", "xls"):
        df = pd.read_excel(file_path, dtype=str, keep_default_na=False)
    else:
        raise ValueError(f"Unsupported file format: .{ext}. Upload CSV or XLSX.")

    mapping = detect_columns(list(df.columns))
    now = datetime.now(timezone.utc).isoformat()
    conn = get_conn()
    cur = conn.cursor()
    ingested = 0
    quarantined = 0

    for idx, row in df.iterrows():
        raw = {str(k): str(v).strip() for k, v in row.to_dict().items()}
        info_val = raw.get(mapping["crime_info"] or "", "").strip()
        ack_val = raw.get(mapping["acknowledgement_no"] or "", "").strip()

        if not info_val or len(info_val) < 10:
            quarantined += 1
            cur.execute(
                "INSERT INTO quarantine (source_file, row_number, reason, raw_json, quarantined_at) VALUES (?, ?, ?, ?, ?)",
                (filename, int(idx) + 2, "Missing or malformed Crime Additional Information", json.dumps(raw), now),
            )
            continue

        cid = ack_val if ack_val else f"CMP-{uuid.uuid4().hex[:8].upper()}"
        try:
            cur.execute(
                """
                INSERT OR REPLACE INTO complaints
                (complaint_id, acknowledgement_no, state, category, sub_category, crime_info, raw_json, ingested_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    cid,
                    ack_val or cid,
                    raw.get(mapping["state"] or "", "Unknown") or "Unknown",
                    raw.get(mapping["category"] or "", "Unclassified") or "Unclassified",
                    raw.get(mapping["sub_category"] or "", "") or "",
                    info_val,
                    json.dumps(raw),
                    now,
                ),
            )
            ingested += 1
        except Exception as exc:
            quarantined += 1
            cur.execute(
                "INSERT INTO quarantine (source_file, row_number, reason, raw_json, quarantined_at) VALUES (?, ?, ?, ?, ?)",
                (filename, int(idx) + 2, str(exc), json.dumps(raw), now),
            )

    conn.commit()
    conn.close()
    return {
        "filename": filename,
        "detected_columns": mapping,
        "ingested": ingested,
        "quarantined": quarantined,
    }
