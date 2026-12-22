import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import * as yaml from 'js-yaml';
import { extractIndicatorsRegex, recommendCategory } from '../src/core/engine';
import type { ScoringRulesConfig } from '../src/core/types';
import { createEvidenceSnapshotSvg } from './documents';
import { SEED_COMPLAINTS, SEED_SITES } from './seed';

import {
  CONFIG_PATH,
  DB_PATH,
  READONLY_CONFIG_PATH,
  READONLY_SCORING_PATH,
  SCORING_PATH,
  ensureRuntimeDirs,
  resolveReadableFile,
} from './paths';

ensureRuntimeDirs();

export { DB_PATH, CONFIG_PATH, SCORING_PATH };

export const db = new DatabaseSync(DB_PATH);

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
  db.exec(`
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

  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM complaints').get() as { cnt: number };
  if (countRow.cnt === 0) {
    seedInitialData();
  }
}

export function seedInitialData(): void {
  const now = new Date().toISOString();
  const insertComplaint = db.prepare(`
    INSERT OR REPLACE INTO complaints
    (complaint_id, acknowledgement_no, state, category, sub_category, amount_lost, incident_date, crime_info, raw_json, ingested_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertIndicator = db.prepare(`
    INSERT INTO indicators (complaint_id, type, raw_value, normalized_value, confidence, source_stage, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  for (const c of SEED_COMPLAINTS) {
    insertComplaint.run(
      c.complaint_id,
      c.complaint_id,
      c.state,
      c.category,
      c.sub_category,
      c.amount_lost,
      c.incident_date,
      c.crime_info,
      JSON.stringify(c),
      now,
    );
    const extracted = extractIndicatorsRegex(c.crime_info, c.complaint_id);
    for (const item of extracted) {
      insertIndicator.run(
        item.complaint_id,
        item.type,
        item.raw_value,
        item.normalized_value,
        item.confidence,
        item.source_stage,
        now,
      );
    }
  }

  db.prepare(`
    INSERT INTO quarantine (source_file, row_number, reason, raw_json, quarantined_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(
    'sample_ncrp_complaints.csv',
    12,
    'Missing or malformed Crime Additional Information',
    JSON.stringify({
      'Acknowledgement No': '',
      'State/UT': '',
      'Incident Date': '2026-12-20',
      'Amount Lost (INR)': 'invalid',
      'Crime Additional Information': '',
    }),
    now,
  );

  const insertIntel = db.prepare(`
    INSERT OR REPLACE INTO domain_intel
    (domain, registrar, creation_date, expiry_date, domain_status, abuse_contact, nameservers, mx_records, resolved_ip, hosting_org, asn, ssl_issuer, ssl_validity, blacklist_hit, lookup_source, cached_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertEv = db.prepare(`
    INSERT OR REPLACE INTO evidence_ledger
    (id, complaint_id, original_url, final_url, domain, http_status, captured_at, screenshot_path, sha256_hash, visible_text, has_form, has_login, has_payment, has_contact, failure_reason, payment_methods_json, ai_category, ai_confidence, ai_rationale, verification_status, verified_category, verified_by, verified_at, verification_remarks, supporting_evidence)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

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

    insertIntel.run(
      s.domain,
      s.intel.registrar,
      s.intel.creation_date,
      s.intel.expiry_date,
      s.intel.domain_status,
      s.intel.abuse_contact,
      s.intel.nameservers,
      s.intel.mx_records,
      s.intel.resolved_ip,
      s.intel.hosting_org,
      s.intel.asn,
      s.intel.ssl_issuer,
      s.intel.ssl_validity,
      s.intel.blacklist_hit,
      'offline-cache',
      now,
    );

    insertEv.run(
      evId,
      s.complaint_id,
      s.original_url,
      s.final_url,
      s.domain,
      s.http_status,
      now,
      snap.relativePath,
      snap.sha256,
      s.visible_text,
      s.has_form,
      s.has_login,
      s.has_payment,
      s.has_contact,
      s.failure_reason,
      JSON.stringify([]),
      rec.category,
      rec.confidence,
      rec.rationale,
      s.verification_status,
      s.verified_category || '',
      s.verified_by || '',
      s.verified_at || '',
      s.verification_remarks || '',
      s.supporting_evidence || '',
    );
  }

  db.prepare(`
    INSERT INTO monitoring_alerts (id, domain, change_type, previous_value, new_value, severity, detected_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    `ALT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
    'sbi-kyc-update.xyz',
    'IP Address Change',
    '198.51.100.23',
    '185.220.101.44',
    'high',
    '2026-12-21T06:00:00.000Z',
  );
  db.prepare(`
    INSERT INTO monitoring_alerts (id, domain, change_type, previous_value, new_value, severity, detected_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    `ALT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
    'fastag-block-fix.tk',
    'Blacklist Status Change',
    '0 (unlisted)',
    '1 (listed)',
    'critical',
    '2026-12-21T07:30:00.000Z',
  );
}
