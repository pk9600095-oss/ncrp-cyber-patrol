import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List
from .database import get_conn
from .domain_intel import lookup_domain

MONITORED_FIELDS = [
    ("resolved_ip", "IP Address Change", "high"),
    ("nameservers", "DNS Nameserver Change", "medium"),
    ("hosting_org", "Hosting Provider Change", "medium"),
    ("registrar", "Registrar Change", "medium"),
    ("ssl_issuer", "SSL Certificate Change", "high"),
    ("blacklist_hit", "Blacklist Status Change", "critical"),
]


def run_monitoring_pass() -> List[Dict[str, Any]]:
    conn = get_conn()
    domains = conn.execute("SELECT * FROM domain_intel").fetchall()
    now = datetime.now(timezone.utc).isoformat()
    alerts: List[Dict[str, Any]] = []

    for row in domains:
        prev = dict(row)
        updated = lookup_domain(prev["domain"], force_refresh=True)
        for field, label, severity in MONITORED_FIELDS:
            old_v = str(prev.get(field, ""))
            new_v = str(updated.get(field, ""))
            if old_v != new_v:
                alert = {
                    "id": f"ALT-{uuid.uuid4().hex[:8].upper()}",
                    "domain": prev["domain"],
                    "change_type": label,
                    "previous_value": old_v,
                    "new_value": new_v,
                    "severity": severity,
                    "detected_at": now,
                }
                conn.execute(
                    "INSERT INTO monitoring_alerts (id, domain, change_type, previous_value, new_value, severity, detected_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                    tuple(alert.values()),
                )
                alerts.append(alert)

    conn.commit()
    conn.close()
    return alerts
