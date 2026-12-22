import socket
import ssl
from datetime import datetime, timezone
from typing import Any, Dict
from .config import load_config
from .database import get_conn


def lookup_domain(domain: str, force_refresh: bool = False) -> Dict[str, Any]:
    domain = domain.strip().lower().removeprefix("www.")
    conn = get_conn()
    if not force_refresh:
        row = conn.execute("SELECT * FROM domain_intel WHERE domain = ?", (domain,)).fetchone()
        if row:
            conn.close()
            return dict(row)

    cfg = load_config()
    allow_live = cfg.get("app", {}).get("allow_live_network_lookups", False)
    blacklist = cfg.get("monitoring", {}).get("blacklist_keywords", [])
    hit = int(any(k.lower() in domain for k in blacklist))
    now = datetime.now(timezone.utc).isoformat()

    info: Dict[str, Any] = {
        "domain": domain,
        "registrar": "unavailable",
        "creation_date": "unavailable",
        "expiry_date": "unavailable",
        "domain_status": "unavailable",
        "abuse_contact": "unavailable",
        "nameservers": "unavailable",
        "mx_records": "unavailable",
        "resolved_ip": "unavailable",
        "hosting_org": "unavailable",
        "asn": "unavailable",
        "ssl_issuer": "unavailable",
        "ssl_validity": "unavailable",
        "blacklist_hit": hit,
        "lookup_source": "offline-cache" if not allow_live else "live-lookup",
        "cached_at": now,
    }

    if allow_live:
        try:
            import whois  # type: ignore

            w = whois.whois(domain)
            info["registrar"] = str(w.registrar or "unavailable")
            info["creation_date"] = str(w.creation_date[0] if isinstance(w.creation_date, list) else w.creation_date or "unavailable")
            info["expiry_date"] = str(w.expiration_date[0] if isinstance(w.expiration_date, list) else w.expiration_date or "unavailable")
            info["domain_status"] = ", ".join(w.status) if isinstance(w.status, list) else str(w.status or "unavailable")
            emails = w.emails if isinstance(w.emails, list) else ([w.emails] if w.emails else [])
            abuse = [e for e in emails if "abuse" in str(e).lower()]
            info["abuse_contact"] = str(abuse[0] if abuse else (emails[0] if emails else "unavailable"))
            ns = w.name_servers if isinstance(w.name_servers, list) else ([w.name_servers] if w.name_servers else [])
            info["nameservers"] = ", ".join(sorted({str(n).lower() for n in ns})) or "unavailable"
        except Exception:
            pass

        try:
            info["resolved_ip"] = socket.gethostbyname(domain)
        except Exception:
            pass

        try:
            import dns.resolver  # type: ignore

            mx = [str(r.exchange).rstrip(".") for r in dns.resolver.resolve(domain, "MX")]
            info["mx_records"] = ", ".join(mx) or "unavailable"
        except Exception:
            pass

        try:
            ctx = ssl.create_default_context()
            with ctx.wrap_socket(socket.socket(), server_hostname=domain) as sock:
                sock.settimeout(5)
                sock.connect((domain, 443))
                cert = sock.getpeercert()
                issuer = dict(x[0] for x in cert.get("issuer", ())).get("organizationName", "unavailable")
                info["ssl_issuer"] = issuer
                info["ssl_validity"] = f"{cert.get('notBefore', 'unavailable')} -> {cert.get('notAfter', 'unavailable')}"
        except Exception:
            pass

    conn.execute(
        """
        INSERT OR REPLACE INTO domain_intel
        (domain, registrar, creation_date, expiry_date, domain_status, abuse_contact, nameservers,
         mx_records, resolved_ip, hosting_org, asn, ssl_issuer, ssl_validity, blacklist_hit, lookup_source, cached_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        tuple(info[k] for k in [
            "domain", "registrar", "creation_date", "expiry_date", "domain_status", "abuse_contact",
            "nameservers", "mx_records", "resolved_ip", "hosting_org", "asn", "ssl_issuer",
            "ssl_validity", "blacklist_hit", "lookup_source", "cached_at",
        ]),
    )
    conn.commit()
    conn.close()
    return info
