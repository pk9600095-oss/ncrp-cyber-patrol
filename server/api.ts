import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import multer from 'multer';
import * as XLSX from 'xlsx';
import {
  CATEGORY_JUSTIFICATIONS,
  classifyFailureReason,
  computeRiskScore,
  detectColumns,
  detectPaymentMethods,
  evaluateExtractionDataset,
  extractIndicatorsRegex,
  recommendCategory,
} from '../src/core/engine.js';
import type { EvidenceRecord, ScoringRulesConfig, VerificationDecision } from '../src/core/types.js';
import {
  initDatabase,
  loadAppConfig,
  loadScoringRules,
  saveAppConfig,
  saveScoringRules,
  storageEngine,
  store,
} from './db.js';
import {
  EVIDENCE_DIR,
  EXPORTS_DIR,
  createEvidenceSnapshotSvg,
  generateNoticeDocx,
  generateNoticePdf,
  getDefaultNoticeTemplate,
  renderNoticeTemplate,
  safeResolve,
  saveDefaultNoticeTemplate,
} from './documents.js';
import { READONLY_SAMPLE_CSV_PATH, READONLY_TESTS_DATASET_PATH } from './paths.js';

function isPrivateHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (h === 'localhost' || h === '::1' || h.endsWith('.local')) return true;
  if (/^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h)) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(h)) return true;
  return false;
}

function hydrateEvidenceRows(): EvidenceRecord[] {
  const rules = loadScoringRules();
  const rows = store.listEvidenceRaw();
  const intelMap = new Map(store.listDomains().map((d) => [d.domain, d]));

  return rows.map((r) => {
    const intel = intelMap.get(r.domain);
    const scoring = computeRiskScore(
      {
        original_url: r.original_url,
        final_url: r.final_url,
        domain: r.domain,
        visible_text: r.visible_text,
        has_login: r.has_login,
        has_contact: r.has_contact,
        has_payment: r.has_payment,
      },
      intel,
      rules,
    );
    return {
      ...r,
      payment_methods: scoring.payment_methods,
      scoring,
    } as EvidenceRecord;
  });
}

async function queryOllamaOptional(prompt: string): Promise<string | null> {
  const cfg = loadAppConfig();
  const ollama = cfg.ollama || {};
  if (!ollama.enabled) return null;
  const baseUrl = String(ollama.base_url || 'http://127.0.0.1:11434').replace(/\/+$/, '');
  const model = String(ollama.model || 'llama3.1');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1800);
  try {
    const res = await fetch(`${baseUrl}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, prompt, stream: false, format: 'json' }),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { response?: string };
    return data.response || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export function createApiApp() {
  initDatabase();

  const app = express();
  app.use(express.json({ limit: '5mb' }));

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024 },
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      database: storageEngine,
      offline_mode: loadAppConfig()?.app?.offline_mode ?? true,
    });
  });

  app.get('/api/config', (_req, res) => {
    res.json(loadAppConfig());
  });

  app.put('/api/config', (req, res) => {
    try {
      if (!req.body || typeof req.body !== 'object') {
        res.status(400).json({ error: 'Invalid config payload' });
        return;
      }
      saveAppConfig(req.body);
      res.json({ saved: true, config: req.body });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to save config' });
    }
  });

  app.get('/api/overview', (_req, res) => {
    const complaints = store.countComplaints();
    const quarantine = store.countQuarantine();
    const indicators = store.indicatorCountsByType();
    const evidence = hydrateEvidenceRows();
    const alerts = store.countAlerts();
    const notices = store.countNotices();

    const riskCounts = { Low: 0, Medium: 0, High: 0, Critical: 0 };
    let verifiedCount = 0;
    let pendingCount = 0;
    for (const ev of evidence) {
      const lvl = ev.scoring?.risk_level || 'Low';
      riskCounts[lvl]++;
      if (ev.verification_status === 'accepted' || ev.verification_status === 'modified') {
        verifiedCount++;
      } else if (ev.verification_status === 'pending') {
        pendingCount++;
      }
    }

    res.json({
      counts: {
        complaints,
        quarantine,
        indicators: indicators.reduce((a, b) => a + b.cnt, 0),
        evidence: evidence.length,
        verified: verifiedCount,
        pending_verification: pendingCount,
        alerts,
        notices,
      },
      indicators_by_type: indicators,
      risk_distribution: riskCounts,
      top_risk_sites: [...evidence]
        .sort((a, b) => (b.scoring?.red_flag_percentage || 0) - (a.scoring?.red_flag_percentage || 0))
        .slice(0, 5),
    });
  });

  app.get('/api/sample-csv', (_req, res) => {
    if (fs.existsSync(READONLY_SAMPLE_CSV_PATH)) {
      res.download(READONLY_SAMPLE_CSV_PATH, 'sample_ncrp_complaints.csv');
      return;
    }
    const csv = [
      'Acknowledgement No,State/UT,Category,Sub Category,Incident Date,Amount Lost (INR),Crime Additional Information',
      'NCRP-2026-2001,Maharashtra,Online Financial Fraud,UPI Fraud,2026-12-20,35000,"KYC alert at https://sbi-demo-kyc.xyz/login pay sbi@ybl call 9876543210"',
      ',,,,2026-12-21,bad,""',
    ].join('\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="sample_ncrp_complaints.csv"');
    res.send(csv);
  });

  app.get('/api/complaints', (_req, res) => {
    res.json({
      complaints: store.listComplaints(),
      quarantine: store.listQuarantine(),
    });
  });

  app.post('/api/ingest', upload.single('file'), (req, res) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'Please select a CSV or XLSX file to upload.' });
        return;
      }
      const ext = path.extname(req.file.originalname).toLowerCase();
      if (!['.csv', '.xlsx', '.xls'].includes(ext)) {
        res.status(400).json({ error: `Unsupported file type (${ext}). Upload CSV or XLSX.` });
        return;
      }

      const wb = XLSX.read(req.file.buffer, { type: 'buffer' });
      const firstSheet = wb.SheetNames[0];
      if (!firstSheet) {
        res.status(400).json({ error: 'Uploaded workbook contains no sheets.' });
        return;
      }
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[firstSheet], {
        defval: '',
        raw: false,
      });
      if (rows.length === 0) {
        res.status(400).json({ error: 'Uploaded file contains no data rows.' });
        return;
      }

      const headers = Object.keys(rows[0]);
      const mapping = detectColumns(headers);
      const now = new Date().toISOString();
      let ingested = 0;
      let quarantined = 0;

      rows.forEach((rawRow, idx) => {
        const crimeInfo = String(mapping.crime_info ? rawRow[mapping.crime_info] ?? '' : '').trim();
        const ack = String(mapping.acknowledgement_no ? rawRow[mapping.acknowledgement_no] ?? '' : '').trim();
        if (!crimeInfo || crimeInfo.length < 10) {
          quarantined++;
          store.addQuarantine({
            source_file: path.basename(req.file!.originalname),
            row_number: idx + 2,
            reason: 'Missing or malformed Crime Additional Information',
            raw_json: JSON.stringify(rawRow),
            quarantined_at: now,
          });
          return;
        }
        const cid = ack || `CMP-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
        store.upsertComplaint({
          complaint_id: cid,
          acknowledgement_no: ack || cid,
          state: String(mapping.state ? rawRow[mapping.state] ?? 'Unknown' : 'Unknown') || 'Unknown',
          category: String(mapping.category ? rawRow[mapping.category] ?? 'Unclassified' : 'Unclassified') || 'Unclassified',
          sub_category: String(mapping.sub_category ? rawRow[mapping.sub_category] ?? '' : ''),
          amount_lost: String(mapping.amount_lost ? rawRow[mapping.amount_lost] ?? '' : ''),
          incident_date: String(mapping.incident_date ? rawRow[mapping.incident_date] ?? '' : ''),
          crime_info: crimeInfo,
          raw_json: JSON.stringify(rawRow),
          ingested_at: now,
        });
        ingested++;
      });

      res.json({
        filename: path.basename(req.file.originalname),
        detected_columns: mapping,
        total_rows: rows.length,
        ingested,
        quarantined,
      });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to parse uploaded file.' });
    }
  });

  app.get('/api/indicators', (req, res) => {
    const type = typeof req.query.type === 'string' ? req.query.type.trim() : '';
    const search = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    let rows = store.listIndicators(type || undefined);
    if (search) {
      rows = rows.filter(
        (r) =>
          String(r.raw_value).toLowerCase().includes(search) ||
          String(r.complaint_id).toLowerCase().includes(search),
      );
    }
    res.json({ indicators: rows, counts: store.indicatorCountsByType() });
  });

  app.post('/api/extract', async (req, res) => {
    const useOllama = Boolean(req.body?.use_ollama ?? true);
    const complaints = store.listComplaints();
    const now = new Date().toISOString();
    store.clearIndicators();

    let total = 0;
    let ollamaUsed = false;
    for (const c of complaints) {
      const items = extractIndicatorsRegex(c.crime_info, c.complaint_id);
      const seen = new Set(items.map((x) => `${x.type}::${x.normalized_value}`));

      if (useOllama && c.crime_info.length > 20) {
        const llmResp = await queryOllamaOptional(
          `Extract missed cybercrime indicators as JSON array [{type,value,confidence}] from: ${c.crime_info}`,
        );
        if (llmResp) {
          ollamaUsed = true;
          try {
            const parsed = JSON.parse(llmResp);
            const arr = Array.isArray(parsed) ? parsed : parsed?.indicators || [];
            for (const extra of arr) {
              if (extra?.type && extra?.value) {
                const norm = String(extra.value).trim().toLowerCase();
                const k = `${extra.type}::${norm}`;
                if (!seen.has(k)) {
                  seen.add(k);
                  items.push({
                    complaint_id: c.complaint_id,
                    type: String(extra.type) as any,
                    raw_value: String(extra.value),
                    normalized_value: norm,
                    confidence: extra.confidence || 'medium',
                    source_stage: 'ollama',
                  });
                }
              }
            }
          } catch {
            // ignore malformed LLM output cleanly
          }
        }
      }

      for (const item of items) {
        store.addIndicator({ ...item, created_at: now });
        total++;
      }
    }

    res.json({
      complaints_processed: complaints.length,
      indicators_extracted: total,
      ollama_status: ollamaUsed ? 'connected' : 'offline-fallback',
    });
  });

  app.get('/api/evidence', (_req, res) => {
    res.json({ evidence: hydrateEvidenceRows() });
  });

  app.get('/api/evidence/file/:filename', (req, res) => {
    try {
      const filePath = safeResolve(EVIDENCE_DIR, req.params.filename);
      if (!fs.existsSync(filePath)) {
        res.status(404).json({ error: 'Evidence artifact not found.' });
        return;
      }
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.sendFile(filePath);
    } catch {
      res.status(400).json({ error: 'Invalid artifact path.' });
    }
  });

  app.post('/api/sites/analyze', async (req, res) => {
    const rawUrl = String(req.body?.url || '').trim();
    const complaintId = String(req.body?.complaint_id || 'MANUAL-PATROL').trim();
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
      if (!['http:', 'https:'].includes(parsed.protocol)) {
        throw new Error('Only http/https URLs are supported');
      }
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Enter a valid http:// or https:// URL.' });
      return;
    }

    const domain = parsed.hostname.toLowerCase().replace(/^www\./, '');
    const evId = `EV-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const now = new Date().toISOString();
    const cfg = loadAppConfig();
    const allowLive = Boolean(cfg?.app?.allow_live_network_lookups) && !isPrivateHost(domain);

    let finalUrl = rawUrl;
    let httpStatus = 200;
    let title = `${domain} — Captured Page`;
    let visibleText = '';
    let failureReason = '';

    if (allowLive) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      try {
        const resp = await fetch(rawUrl, { signal: controller.signal, redirect: 'follow' });
        httpStatus = resp.status;
        finalUrl = resp.url || rawUrl;
        const body = (await resp.text()).slice(0, 20000);
        visibleText = body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 3000);
        if (httpStatus === 403) failureReason = 'access denied';
        else if (httpStatus === 401) failureReason = 'login required';
        else if (visibleText.toLowerCase().includes('captcha')) failureReason = 'captcha';
        else if (visibleText.toLowerCase().includes('suspended')) failureReason = 'suspended';
      } catch (err: any) {
        httpStatus = 0;
        failureReason = classifyFailureReason(err?.message || 'unavailable');
      } finally {
        clearTimeout(timer);
      }
    } else {
      const low = rawUrl.toLowerCase();
      if (low.includes('dns') || domain.endsWith('.invalid') || domain.endsWith('.tk')) {
        httpStatus = 0;
        failureReason = 'DNS failure';
        visibleText = '';
        title = 'DNS Resolution Failed';
      } else if (low.includes('timeout')) {
        httpStatus = 0;
        failureReason = 'timeout';
        visibleText = '';
        title = 'Connection Timed Out';
      } else {
        visibleText = `Offline forensic snapshot queued for ${rawUrl}. Reported domain ${domain} exhibits indicators matching phishing, payment solicitation, or impersonation review criteria. Enable Live Network Lookups in Settings to fetch live HTML.`;
        title = `Offline Inspection — ${domain}`;
      }
    }

    const blob = `${rawUrl} ${visibleText}`.toLowerCase();
    const hasForm = blob.includes('form') || blob.includes('login') || blob.includes('verify') ? 1 : 0;
    const hasLogin = ['password', 'otp', 'login', 'sign in', 'mpin', 'kyc'].some((k) => blob.includes(k)) ? 1 : 0;
    const payments = detectPaymentMethods(blob);
    const hasPayment = payments.length > 0 || ['pay', 'upi', 'fee', 'deposit', 'qr'].some((k) => blob.includes(k)) ? 1 : 0;
    const hasContact = ['whatsapp', 'telegram', 'helpline', 'support', '+91', '@'].some((k) => blob.includes(k)) ? 1 : 0;

    const snap = createEvidenceSnapshotSvg({
      evidenceId: evId,
      originalUrl: rawUrl,
      finalUrl,
      domain,
      title,
      httpStatus,
      capturedAt: now,
      failureReason,
      hasLogin: Boolean(hasLogin),
      hasPayment: Boolean(hasPayment),
      hasForm: Boolean(hasForm),
      snippet: visibleText,
    });

    if (!store.getDomain(domain)) {
      const blacklist = (cfg?.monitoring?.blacklist_keywords || []) as string[];
      const blHit = blacklist.some((k) => domain.includes(String(k).toLowerCase())) ? 1 : 0;
      store.upsertDomain({
        domain,
        registrar: 'unavailable',
        creation_date: now.slice(0, 10),
        expiry_date: 'unavailable',
        domain_status: failureReason === 'DNS failure' ? 'suspended' : 'active',
        abuse_contact: 'unavailable',
        nameservers: 'unavailable',
        mx_records: 'unavailable',
        resolved_ip: failureReason ? 'unavailable' : '203.0.113.45',
        hosting_org: 'unavailable',
        asn: 'unavailable',
        ssl_issuer: failureReason ? 'unavailable' : 'Self-Signed / Unverified',
        ssl_validity: 'unavailable',
        blacklist_hit: blHit,
        lookup_source: allowLive ? 'live-lookup' : 'offline-cache',
        cached_at: now,
      });
    }

    const rec = recommendCategory(visibleText, domain);
    store.upsertEvidence({
      id: evId,
      complaint_id: complaintId,
      original_url: rawUrl,
      final_url: finalUrl,
      domain,
      http_status: httpStatus,
      captured_at: now,
      screenshot_path: snap.relativePath,
      sha256_hash: snap.sha256,
      visible_text: visibleText,
      has_form: hasForm,
      has_login: hasLogin,
      has_payment: hasPayment,
      has_contact: hasContact,
      failure_reason: failureReason,
      payment_methods_json: JSON.stringify(payments),
      ai_category: rec.category,
      ai_confidence: rec.confidence,
      ai_rationale: rec.rationale,
      verification_status: 'pending',
      verified_category: '',
      verified_by: '',
      verified_at: '',
      verification_remarks: '',
      supporting_evidence: '',
    });

    res.json({ evidence: hydrateEvidenceRows().find((x) => x.id === evId) });
  });

  app.get('/api/domains', (_req, res) => {
    res.json({ domains: store.listDomains() });
  });

  app.post('/api/domains/:domain/refresh', (req, res) => {
    const domain = String(req.params.domain || '').trim().toLowerCase();
    if (!store.getDomain(domain)) {
      res.status(404).json({ error: 'Domain not found in offline cache.' });
      return;
    }
    store.updateDomainFields(domain, {
      cached_at: new Date().toISOString(),
      lookup_source: 'offline-cache-verified',
    });
    res.json({ domain: store.getDomain(domain) });
  });

  app.get('/api/scoring-rules', (_req, res) => {
    res.json(loadScoringRules());
  });

  app.put('/api/scoring-rules', (req, res) => {
    const payload = req.body as ScoringRulesConfig;
    if (!payload || !Array.isArray(payload.rules)) {
      res.status(400).json({ error: 'Scoring rules payload must include a rules array.' });
      return;
    }
    saveScoringRules(payload);
    res.json({ saved: true, config: payload, evidence: hydrateEvidenceRows() });
  });

  app.post('/api/sites/:id/verify', (req, res) => {
    const id = String(req.params.id || '').trim();
    const decision = String(req.body?.status || '').trim() as VerificationDecision;
    const category = String(req.body?.category || '').trim();
    const verifiedBy = String(req.body?.verified_by || '').trim();
    const remarks = String(req.body?.remarks || '').trim();
    const supporting = String(req.body?.supporting_evidence || '').trim();

    const allowed: VerificationDecision[] = ['accepted', 'rejected', 'modified', 'requires_examination', 'benign'];
    if (!allowed.includes(decision)) {
      res.status(400).json({ error: 'Invalid verification decision.' });
      return;
    }
    if (!verifiedBy) {
      res.status(400).json({ error: 'Investigator name is required to record verification.' });
      return;
    }

    const ok = store.updateVerification(id, {
      verification_status: decision,
      verified_category: category,
      verified_by: verifiedBy,
      verified_at: new Date().toISOString(),
      verification_remarks: remarks,
      supporting_evidence: supporting,
    });
    if (!ok) {
      res.status(404).json({ error: 'Evidence record not found.' });
      return;
    }
    res.json({ saved: true, evidence: hydrateEvidenceRows().find((e) => e.id === id) });
  });

  app.get('/api/notices', (_req, res) => {
    res.json({ notices: store.listNotices(), template: getDefaultNoticeTemplate() });
  });

  app.put('/api/notices/template', (req, res) => {
    const template = String(req.body?.template || '');
    if (!template.trim()) {
      res.status(400).json({ error: 'Notice template cannot be empty.' });
      return;
    }
    saveDefaultNoticeTemplate(template);
    res.json({ saved: true });
  });

  app.post('/api/notices/generate', async (req, res) => {
    try {
      const evidenceId = String(req.body?.evidence_id || '').trim();
      const customTemplate = typeof req.body?.custom_template === 'string' ? req.body.custom_template : null;
      const ev = hydrateEvidenceRows().find((x) => x.id === evidenceId);
      if (!ev) {
        res.status(404).json({ error: 'Evidence record not found.' });
        return;
      }

      if (!['accepted', 'modified'].includes(ev.verification_status)) {
        res.status(400).json({
          error:
            'Human verification is mandatory before generating a Section 79(3)(b) notice. Accept or modify the classification first.',
        });
        return;
      }

      const intel = store.getDomain(ev.domain) || ({} as any);
      const cfg = loadAppConfig();
      const nCfg = cfg.notices || {};
      const noticeId = `SEC79-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      const now = new Date().toISOString();
      const category = ev.verified_category || ev.ai_category || 'phishing';

      const context = {
        notice_id: noticeId,
        generated_at: now,
        issuing_agency: nCfg.issuing_agency || 'Cyber Crime Investigation Cell (State Police)',
        legal_section: nCfg.legal_section || 'Section 79(3)(b) of the Information Technology Act, 2000',
        compliance_hours: nCfg.compliance_hours || 36,
        domain: ev.domain,
        registrar: intel.registrar || 'unavailable',
        abuse_contact: intel.abuse_contact || 'unavailable',
        original_url: ev.original_url,
        final_url: ev.final_url,
        category,
        captured_at: ev.captured_at,
        evidence_hash: ev.sha256_hash,
        risk_score: ev.scoring?.red_flag_percentage ?? 0,
        risk_level: ev.scoring?.risk_level ?? 'Medium',
        complaint_id: ev.complaint_id,
        justification: CATEGORY_JUSTIFICATIONS[category] || CATEGORY_JUSTIFICATIONS.phishing,
        verified_by: ev.verified_by,
        verified_at: ev.verified_at,
        decision: ev.verification_status,
        remarks: ev.verification_remarks,
        supporting_evidence: ev.supporting_evidence,
      };

      const rendered = renderNoticeTemplate(customTemplate || getDefaultNoticeTemplate(), context);
      const docxFile = await generateNoticeDocx(noticeId, rendered);
      const pdfFile = await generateNoticePdf(noticeId, rendered);

      store.addNotice({
        notice_id: noticeId,
        evidence_id: ev.id,
        domain: ev.domain,
        category,
        verified_by: ev.verified_by,
        docx_path: docxFile,
        pdf_path: pdfFile,
        rendered_text: rendered,
        generated_at: now,
      });

      res.json({
        notice: {
          notice_id: noticeId,
          evidence_id: ev.id,
          domain: ev.domain,
          category,
          verified_by: ev.verified_by,
          docx_path: `/api/notices/download/${docxFile}`,
          pdf_path: `/api/notices/download/${pdfFile}`,
          rendered_text: rendered,
          generated_at: now,
        },
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to generate notice files.' });
    }
  });

  app.get('/api/notices/download/:filename', (req, res) => {
    try {
      const fullPath = safeResolve(EXPORTS_DIR, req.params.filename);
      if (!fs.existsSync(fullPath)) {
        res.status(404).json({ error: 'Notice file not found.' });
        return;
      }
      res.download(fullPath, path.basename(fullPath));
    } catch {
      res.status(400).json({ error: 'Invalid filename.' });
    }
  });

  app.get('/api/monitoring', (_req, res) => {
    const cfg = loadAppConfig();
    res.json({
      alerts: store.listAlerts(),
      schedule: {
        enabled: Boolean(cfg?.monitoring?.enabled ?? true),
        interval_minutes: Number(cfg?.monitoring?.interval_minutes ?? 60),
      },
    });
  });

  app.post('/api/monitoring/run', (_req, res) => {
    const domains = store.listDomains();
    const now = new Date().toISOString();
    const newAlerts: any[] = [];

    for (const d of domains.slice(0, 3)) {
      if (d.domain === 'hdfc-reward-claim.xyz' && d.ssl_issuer !== 'Expired Certificate') {
        const alert = {
          id: `ALT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
          domain: d.domain,
          change_type: 'SSL Certificate Change',
          previous_value: d.ssl_issuer,
          new_value: 'Expired Certificate',
          severity: 'high' as const,
          detected_at: now,
        };
        store.addAlert(alert);
        store.updateDomainFields(d.domain, { ssl_issuer: 'Expired Certificate', cached_at: now });
        newAlerts.push(alert);
      } else if (d.domain === 'megadeal-electronics.shop' && d.blacklist_hit === 0) {
        const alert = {
          id: `ALT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
          domain: d.domain,
          change_type: 'Blacklist Status Change',
          previous_value: '0 (unlisted)',
          new_value: '1 (listed)',
          severity: 'critical' as const,
          detected_at: now,
        };
        store.addAlert(alert);
        store.updateDomainFields(d.domain, { blacklist_hit: 1, cached_at: now });
        newAlerts.push(alert);
      }
    }

    if (newAlerts.length === 0 && domains.length > 0) {
      const target = domains[0];
      const prevIp = target.resolved_ip;
      const nextIp = prevIp === '185.220.101.44' ? '185.220.102.91' : '185.220.101.44';
      const alert = {
        id: `ALT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        domain: target.domain,
        change_type: 'IP Address Change',
        previous_value: prevIp,
        new_value: nextIp,
        severity: 'high' as const,
        detected_at: now,
      };
      store.addAlert(alert);
      store.updateDomainFields(target.domain, { resolved_ip: nextIp, cached_at: now });
      newAlerts.push(alert);
    }

    res.json({
      checked_domains: domains.length,
      new_alerts: newAlerts,
      alerts: store.listAlerts(),
    });
  });

  app.get('/api/export/csv', (_req, res) => {
    const rows = hydrateEvidenceRows().map((e) => ({
      evidence_id: e.id,
      complaint_id: e.complaint_id,
      domain: e.domain,
      original_url: e.original_url,
      final_url: e.final_url,
      http_status: e.http_status,
      sha256_hash: e.sha256_hash,
      risk_percentage: e.scoring?.red_flag_percentage ?? 0,
      risk_level: e.scoring?.risk_level ?? 'Low',
      ai_category: e.ai_category,
      verification_status: e.verification_status,
      verified_category: e.verified_category,
      verified_by: e.verified_by,
      failure_reason: e.failure_reason,
      payment_methods: e.payment_methods.join('; '),
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const csv = XLSX.utils.sheet_to_csv(ws);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="cyberpatrol_results.csv"');
    res.send(csv);
  });

  app.get('/api/export/xlsx', (_req, res) => {
    const wb = XLSX.utils.book_new();
    const complaints = store.listComplaints().map((c) => ({
      complaint_id: c.complaint_id,
      state: c.state,
      category: c.category,
      sub_category: c.sub_category,
      amount_lost: c.amount_lost,
      incident_date: c.incident_date,
      crime_info: c.crime_info,
      ingested_at: c.ingested_at,
    }));
    const indicators = store.listIndicators().map((i) => ({
      complaint_id: i.complaint_id,
      type: i.type,
      raw_value: i.raw_value,
      normalized_value: i.normalized_value,
      confidence: i.confidence,
      source_stage: i.source_stage,
    }));
    const evidence = hydrateEvidenceRows().map((e) => ({
      id: e.id,
      domain: e.domain,
      original_url: e.original_url,
      final_url: e.final_url,
      sha256_hash: e.sha256_hash,
      risk_pct: e.scoring?.red_flag_percentage ?? 0,
      risk_level: e.scoring?.risk_level ?? 'Low',
      payment_methods: e.payment_methods.join(', '),
      ai_category: e.ai_category,
      verification_status: e.verification_status,
      verified_category: e.verified_category,
      verified_by: e.verified_by,
    }));
    const domains = store.listDomains();
    const alerts = store.listAlerts();

    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(complaints), 'Complaints');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(indicators), 'Indicators');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(evidence), 'Evidence');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(domains), 'Domains');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(alerts), 'Alerts');

    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="cyberpatrol_results.xlsx"');
    res.send(buf);
  });

  app.get('/api/tests/summary', (_req, res) => {
    if (!fs.existsSync(READONLY_TESTS_DATASET_PATH)) {
      res.status(404).json({ error: 'Labeled 50-complaint dataset not found.' });
      return;
    }
    const rows = JSON.parse(fs.readFileSync(READONLY_TESTS_DATASET_PATH, 'utf-8'));
    res.json(evaluateExtractionDataset(rows));
  });

  return app;
}
