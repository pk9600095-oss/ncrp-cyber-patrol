import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import * as yaml from 'js-yaml';
import { extractIndicatorsRegex, recommendCategory } from '../src/core/engine.js';
import type {
  ComplaintRecord,
  DomainIntelRecord,
  EvidenceRecord,
  ExtractedIndicator,
  MonitoringAlert,
  NoticeRecord,
  QuarantineRecord,
  ScoringRulesConfig,
} from '../src/core/types.js';
import { createEvidenceSnapshotSvg } from './documents.js';
import {
  CONFIG_PATH,
  DATA_DIR,
  DB_PATH,
  READONLY_CONFIG_PATH,
  READONLY_SCORING_PATH,
  SCORING_PATH,
  ensureRuntimeDirs,
  resolveReadableFile,
} from './paths.js';
import { SEED_COMPLAINTS, SEED_SITES } from './seed.js';

ensureRuntimeDirs();

export { DB_PATH, CONFIG_PATH, SCORING_PATH };

type SqliteDb = {
  exec(sql: string): void;
  prepare(sql: string): {
    all(...params: any[]): any[];
    get(...params: any[]): any;
    run(...params: any[]): any;
  };
};

interface JsonStoreState {
  complaints: ComplaintRecord[];
  quarantine: QuarantineRecord[];
  nextQuarantineId: number;
  indicators: ExtractedIndicator[];
  nextIndicatorId: number;
  evidence_ledger: Array<Omit<EvidenceRecord, 'payment_methods' | 'scoring'> & { payment_methods_json: string }>;
  domain_intel: DomainIntelRecord[];
  monitoring_alerts: MonitoringAlert[];
  notices: NoticeRecord[];
}

const JSON_STORE_PATH = path.resolve(DATA_DIR, 'store.json');

function tryOpenSqlite(): SqliteDb | null {
  try {
    const req = createRequire(import.meta.url);
    const modName = 'node:' + 'sqlite';
    const sqlite = req(modName) as { DatabaseSync?: new (p: string) => SqliteDb };
    if (!sqlite || typeof sqlite.DatabaseSync !== 'function') return null;
    const instance = new sqlite.DatabaseSync(DB_PATH);
    return instance;
  } catch {
    return null;
  }
}

let sqliteDb: SqliteDb | null = null;
let jsonState: JsonStoreState | null = null;
let initialized = false;
export let storageEngine: 'sqlite' | 'json-store' = 'json-store';

function emptyJsonState(): JsonStoreState {
  return {
    complaints: [],
    quarantine: [],
    nextQuarantineId: 1,
    indicators: [],
    nextIndicatorId: 1,
    evidence_ledger: [],
    domain_intel: [],
    monitoring_alerts: [],
    notices: [],
  };
}

function persistJson(): void {
  if (!jsonState) return;
  try {
    ensureRuntimeDirs();
    fs.writeFileSync(JSON_STORE_PATH, JSON.stringify(jsonState), 'utf-8');
  } catch {
    // keep in-memory state alive even if disk write fails
  }
}

function loadJsonState(): JsonStoreState {
  try {
    if (fs.existsSync(JSON_STORE_PATH)) {
      return JSON.parse(fs.readFileSync(JSON_STORE_PATH, 'utf-8')) as JsonStoreState;
    }
  } catch {
    // fall through to clean empty state
  }
  return emptyJsonState();
}

export function loadAppConfig(): Record<string, any> {
  try {
    const target = resolveReadableFile(CONFIG_PATH, READONLY_CONFIG_PATH);
    if (!fs.existsSync(target)) return {};
    return (yaml.load(fs.readFileSync(target, 'utf-8')) as Record<string, any>) || {};
  } catch {
    return {};
  }
}

export function saveAppConfig(cfg: Record<string, any>): void {
  ensureRuntimeDirs();
  fs.writeFileSync(CONFIG_PATH, yaml.dump(cfg), 'utf-8');
}

export function loadScoringRules(): ScoringRulesConfig {
  const fallback: ScoringRulesConfig = {
    max_category_share: 0.3,
    thresholds: { low_max: 24, medium_max: 49, high_max: 74, critical_min: 75 },
    rules: [],
  };
  try {
    const target = resolveReadableFile(SCORING_PATH, READONLY_SCORING_PATH);
    if (!fs.existsSync(target)) return fallback;
    return (yaml.load(fs.readFileSync(target, 'utf-8')) as ScoringRulesConfig) || fallback;
  } catch {
    return fallback;
  }
}

export function saveScoringRules(rules: ScoringRulesConfig): void {
  ensureRuntimeDirs();
  fs.writeFileSync(SCORING_PATH, yaml.dump(rules), 'utf-8');
}

export function initDatabase(): void {
  if (initialized) return;
  ensureRuntimeDirs();
  sqliteDb = tryOpenSqlite();

  if (sqliteDb) {
    storageEngine = 'sqlite';
    sqliteDb.exec(`
      CREATE TABLE IF NOT EXISTS complaints (
        complaint_id TEXT PRIMARY KEY,
        acknowledgement_no TEXT,
        state TEXT,
        category TEXT,
        sub_category TEXT,
        amount_lost TEXT,
        incident_date TEXT,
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
    `);
    initialized = true;
    const countRow = sqliteDb.prepare('SELECT COUNT(*) as cnt FROM complaints').get() as { cnt: number };
    if (countRow.cnt === 0) seedInitialData();
  } else {
    storageEngine = 'json-store';
    jsonState = loadJsonState();
    initialized = true;
    if (jsonState.complaints.length === 0) seedInitialData();
  }
}

export const store = {
  countComplaints(): number {
    if (sqliteDb) return (sqliteDb.prepare('SELECT COUNT(*) as cnt FROM complaints').get() as any).cnt;
    return jsonState?.complaints.length || 0;
  },
  countQuarantine(): number {
    if (sqliteDb) return (sqliteDb.prepare('SELECT COUNT(*) as cnt FROM quarantine').get() as any).cnt;
    return jsonState?.quarantine.length || 0;
  },
  countAlerts(): number {
    if (sqliteDb) return (sqliteDb.prepare('SELECT COUNT(*) as cnt FROM monitoring_alerts').get() as any).cnt;
    return jsonState?.monitoring_alerts.length || 0;
  },
  countNotices(): number {
    if (sqliteDb) return (sqliteDb.prepare('SELECT COUNT(*) as cnt FROM notices').get() as any).cnt;
    return jsonState?.notices.length || 0;
  },

  listComplaints(): ComplaintRecord[] {
    if (sqliteDb) {
      return sqliteDb.prepare('SELECT * FROM complaints ORDER BY ingested_at DESC, complaint_id DESC').all() as unknown as ComplaintRecord[];
    }
    return [...(jsonState?.complaints || [])].sort(
      (a, b) => b.ingested_at.localeCompare(a.ingested_at) || b.complaint_id.localeCompare(a.complaint_id),
    );
  },
  upsertComplaint(c: ComplaintRecord): void {
    if (sqliteDb) {
      sqliteDb.prepare(`
        INSERT OR REPLACE INTO complaints
        (complaint_id, acknowledgement_no, state, category, sub_category, amount_lost, incident_date, crime_info, raw_json, ingested_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(c.complaint_id, c.acknowledgement_no, c.state, c.category, c.sub_category, c.amount_lost, c.incident_date, c.crime_info, c.raw_json, c.ingested_at);
      return;
    }
    if (!jsonState) return;
    const idx = jsonState.complaints.findIndex((x) => x.complaint_id === c.complaint_id);
    if (idx >= 0) jsonState.complaints[idx] = c;
    else jsonState.complaints.push(c);
    persistJson();
  },

  listQuarantine(): QuarantineRecord[] {
    if (sqliteDb) return sqliteDb.prepare('SELECT * FROM quarantine ORDER BY id DESC').all() as unknown as QuarantineRecord[];
    return [...(jsonState?.quarantine || [])].sort((a, b) => b.id - a.id);
  },
  addQuarantine(q: Omit<QuarantineRecord, 'id'>): void {
    if (sqliteDb) {
      sqliteDb.prepare(`
        INSERT INTO quarantine (source_file, row_number, reason, raw_json, quarantined_at)
        VALUES (?, ?, ?, ?, ?)
      `).run(q.source_file, q.row_number, q.reason, q.raw_json, q.quarantined_at);
      return;
    }
    if (!jsonState) return;
    jsonState.quarantine.push({ ...q, id: jsonState.nextQuarantineId++ });
    persistJson();
  },

  clearIndicators(): void {
    if (sqliteDb) {
      sqliteDb.exec('DELETE FROM indicators');
      return;
    }
    if (!jsonState) return;
    jsonState.indicators = [];
    persistJson();
  },
  addIndicator(item: Omit<ExtractedIndicator, 'id'>): void {
    if (sqliteDb) {
      sqliteDb.prepare(`
        INSERT INTO indicators (complaint_id, type, raw_value, normalized_value, confidence, source_stage, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(item.complaint_id, item.type, item.raw_value, item.normalized_value, item.confidence, item.source_stage, item.created_at || '');
      return;
    }
    if (!jsonState) return;
    jsonState.indicators.push({ ...item, id: jsonState.nextIndicatorId++ });
    persistJson();
  },
  listIndicators(type?: string): ExtractedIndicator[] {
    if (sqliteDb) {
      return (
        type
          ? sqliteDb.prepare('SELECT * FROM indicators WHERE type = ? ORDER BY id DESC').all(type)
          : sqliteDb.prepare('SELECT * FROM indicators ORDER BY id DESC').all()
      ) as unknown as ExtractedIndicator[];
    }
    const items = jsonState?.indicators || [];
    const filtered = type ? items.filter((i) => i.type === type) : items;
    return [...filtered].sort((a, b) => (b.id || 0) - (a.id || 0));
  },
  indicatorCountsByType(): Array<{ type: string; cnt: number }> {
    if (sqliteDb) {
      return sqliteDb.prepare('SELECT type, COUNT(*) as cnt FROM indicators GROUP BY type ORDER BY cnt DESC').all() as Array<{
        type: string;
        cnt: number;
      }>;
    }
    const map = new Map<string, number>();
    for (const item of jsonState?.indicators || []) {
      map.set(item.type, (map.get(item.type) || 0) + 1);
    }
    return Array.from(map.entries())
      .map(([type, cnt]) => ({ type, cnt }))
      .sort((a, b) => b.cnt - a.cnt);
  },

  listEvidenceRaw(): Array<Omit<EvidenceRecord, 'payment_methods' | 'scoring'> & { payment_methods_json: string }> {
    if (sqliteDb) {
      return sqliteDb.prepare('SELECT * FROM evidence_ledger ORDER BY captured_at DESC, id ASC').all() as any[];
    }
    return [...(jsonState?.evidence_ledger || [])].sort(
      (a, b) => b.captured_at.localeCompare(a.captured_at) || a.id.localeCompare(b.id),
    );
  },
  upsertEvidence(ev: Omit<EvidenceRecord, 'payment_methods' | 'scoring'> & { payment_methods_json: string }): void {
    if (sqliteDb) {
      sqliteDb.prepare(`
        INSERT OR REPLACE INTO evidence_ledger
        (id, complaint_id, original_url, final_url, domain, http_status, captured_at, screenshot_path, sha256_hash, visible_text, has_form, has_login, has_payment, has_contact, failure_reason, payment_methods_json, ai_category, ai_confidence, ai_rationale, verification_status, verified_category, verified_by, verified_at, verification_remarks, supporting_evidence)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        ev.id, ev.complaint_id, ev.original_url, ev.final_url, ev.domain, ev.http_status, ev.captured_at,
        ev.screenshot_path, ev.sha256_hash, ev.visible_text, ev.has_form, ev.has_login, ev.has_payment,
        ev.has_contact, ev.failure_reason, ev.payment_methods_json, ev.ai_category, ev.ai_confidence,
        ev.ai_rationale, ev.verification_status, ev.verified_category, ev.verified_by, ev.verified_at,
        ev.verification_remarks, ev.supporting_evidence,
      );
      return;
    }
    if (!jsonState) return;
    const idx = jsonState.evidence_ledger.findIndex((x) => x.id === ev.id);
    if (idx >= 0) jsonState.evidence_ledger[idx] = ev;
    else jsonState.evidence_ledger.push(ev);
    persistJson();
  },
  updateVerification(
    id: string,
    fields: {
      verification_status: EvidenceRecord['verification_status'];
      verified_category: string;
      verified_by: string;
      verified_at: string;
      verification_remarks: string;
      supporting_evidence: string;
    },
  ): boolean {
    if (sqliteDb) {
      const existing = sqliteDb.prepare('SELECT id FROM evidence_ledger WHERE id = ?').get(id);
      if (!existing) return false;
      sqliteDb.prepare(`
        UPDATE evidence_ledger
        SET verification_status = ?, verified_category = ?, verified_by = ?, verified_at = ?,
            verification_remarks = ?, supporting_evidence = ?
        WHERE id = ?
      `).run(
        fields.verification_status,
        fields.verified_category,
        fields.verified_by,
        fields.verified_at,
        fields.verification_remarks,
        fields.supporting_evidence,
        id,
      );
      return true;
    }
    if (!jsonState) return false;
    const row = jsonState.evidence_ledger.find((x) => x.id === id);
    if (!row) return false;
    Object.assign(row, fields);
    persistJson();
    return true;
  },

  listDomains(): DomainIntelRecord[] {
    if (sqliteDb) {
      return sqliteDb.prepare('SELECT * FROM domain_intel ORDER BY blacklist_hit DESC, domain ASC').all() as unknown as DomainIntelRecord[];
    }
    return [...(jsonState?.domain_intel || [])].sort(
      (a, b) => b.blacklist_hit - a.blacklist_hit || a.domain.localeCompare(b.domain),
    );
  },
  getDomain(domain: string): DomainIntelRecord | undefined {
    if (sqliteDb) {
      return sqliteDb.prepare('SELECT * FROM domain_intel WHERE domain = ?').get(domain) as unknown as DomainIntelRecord | undefined;
    }
    return jsonState?.domain_intel.find((d) => d.domain === domain);
  },
  upsertDomain(d: DomainIntelRecord): void {
    if (sqliteDb) {
      sqliteDb.prepare(`
        INSERT OR REPLACE INTO domain_intel
        (domain, registrar, creation_date, expiry_date, domain_status, abuse_contact, nameservers, mx_records, resolved_ip, hosting_org, asn, ssl_issuer, ssl_validity, blacklist_hit, lookup_source, cached_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        d.domain, d.registrar, d.creation_date, d.expiry_date, d.domain_status, d.abuse_contact,
        d.nameservers, d.mx_records, d.resolved_ip, d.hosting_org, d.asn, d.ssl_issuer,
        d.ssl_validity, d.blacklist_hit, d.lookup_source, d.cached_at,
      );
      return;
    }
    if (!jsonState) return;
    const idx = jsonState.domain_intel.findIndex((x) => x.domain === d.domain);
    if (idx >= 0) jsonState.domain_intel[idx] = d;
    else jsonState.domain_intel.push(d);
    persistJson();
  },
  updateDomainFields(domain: string, patch: Partial<DomainIntelRecord>): void {
    const existing = this.getDomain(domain);
    if (!existing) return;
    this.upsertDomain({ ...existing, ...patch });
  },

  listAlerts(): MonitoringAlert[] {
    if (sqliteDb) {
      return sqliteDb.prepare('SELECT * FROM monitoring_alerts ORDER BY detected_at DESC').all() as unknown as MonitoringAlert[];
    }
    return [...(jsonState?.monitoring_alerts || [])].sort((a, b) => b.detected_at.localeCompare(a.detected_at));
  },
  addAlert(a: MonitoringAlert): void {
    if (sqliteDb) {
      sqliteDb.prepare(`
        INSERT INTO monitoring_alerts (id, domain, change_type, previous_value, new_value, severity, detected_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(a.id, a.domain, a.change_type, a.previous_value, a.new_value, a.severity, a.detected_at);
      return;
    }
    if (!jsonState) return;
    jsonState.monitoring_alerts.push(a);
    persistJson();
  },

  listNotices(): NoticeRecord[] {
    if (sqliteDb) {
      return sqliteDb.prepare('SELECT * FROM notices ORDER BY generated_at DESC').all() as unknown as NoticeRecord[];
    }
    return [...(jsonState?.notices || [])].sort((a, b) => b.generated_at.localeCompare(a.generated_at));
  },
  addNotice(n: NoticeRecord): void {
    if (sqliteDb) {
      sqliteDb.prepare(`
        INSERT INTO notices (notice_id, evidence_id, domain, category, verified_by, docx_path, pdf_path, rendered_text, generated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(n.notice_id, n.evidence_id, n.domain, n.category, n.verified_by, n.docx_path, n.pdf_path, n.rendered_text, n.generated_at);
      return;
    }
    if (!jsonState) return;
    jsonState.notices.push(n);
    persistJson();
  },
};

export function seedInitialData(): void {
  const now = new Date().toISOString();
  for (const c of SEED_COMPLAINTS) {
    store.upsertComplaint({
      complaint_id: c.complaint_id,
      acknowledgement_no: c.complaint_id,
      state: c.state,
      category: c.category,
      sub_category: c.sub_category,
      amount_lost: c.amount_lost,
      incident_date: c.incident_date,
      crime_info: c.crime_info,
      raw_json: JSON.stringify(c),
      ingested_at: now,
    });
    const extracted = extractIndicatorsRegex(c.crime_info, c.complaint_id);
    for (const item of extracted) {
      store.addIndicator({ ...item, created_at: now });
    }
  }

  store.addQuarantine({
    source_file: 'sample_ncrp_complaints.csv',
    row_number: 12,
    reason: 'Missing or malformed Crime Additional Information',
    raw_json: JSON.stringify({
      'Acknowledgement No': '',
      'State/UT': '',
      'Incident Date': '2026-12-20',
      'Amount Lost (INR)': 'invalid',
      'Crime Additional Information': '',
    }),
    quarantined_at: now,
  });

  for (let i = 0; i < SEED_SITES.length; i++) {
    const s = SEED_SITES[i];
    const evId = `EV-${String(1001 + i).padStart(4, '0')}`;
    const snap = createEvidenceSnapshotSvg({
      evidenceId: evId,
      originalUrl: s.original_url,
      finalUrl: s.final_url,
      domain: s.domain,
      title: s.title,
      httpStatus: s.http_status,
      capturedAt: now,
      failureReason: s.failure_reason,
      hasLogin: Boolean(s.has_login),
      hasPayment: Boolean(s.has_payment),
      hasForm: Boolean(s.has_form),
      snippet: s.visible_text,
    });

    const rec = recommendCategory(s.visible_text, s.domain);

    store.upsertDomain({
      domain: s.domain,
      ...s.intel,
      lookup_source: 'offline-cache',
      cached_at: now,
    });

    store.upsertEvidence({
      id: evId,
      complaint_id: s.complaint_id,
      original_url: s.original_url,
      final_url: s.final_url,
      domain: s.domain,
      http_status: s.http_status,
      captured_at: now,
      screenshot_path: snap.relativePath,
      sha256_hash: snap.sha256,
      visible_text: s.visible_text,
      has_form: s.has_form,
      has_login: s.has_login,
      has_payment: s.has_payment,
      has_contact: s.has_contact,
      failure_reason: s.failure_reason,
      payment_methods_json: JSON.stringify([]),
      ai_category: rec.category,
      ai_confidence: rec.confidence,
      ai_rationale: rec.rationale,
      verification_status: s.verification_status,
      verified_category: s.verified_category || '',
      verified_by: s.verified_by || '',
      verified_at: s.verified_at || '',
      verification_remarks: s.verification_remarks || '',
      supporting_evidence: s.supporting_evidence || '',
    });
  }

  store.addAlert({
    id: `ALT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
    domain: 'sbi-kyc-update.xyz',
    change_type: 'IP Address Change',
    previous_value: '198.51.100.23',
    new_value: '185.220.101.44',
    severity: 'high',
    detected_at: '2026-12-21T06:00:00.000Z',
  });
  store.addAlert({
    id: `ALT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
    domain: 'fastag-block-fix.tk',
    change_type: 'Blacklist Status Change',
    previous_value: '0 (unlisted)',
    new_value: '1 (listed)',
    severity: 'critical',
    detected_at: '2026-12-21T07:30:00.000Z',
  });
}
