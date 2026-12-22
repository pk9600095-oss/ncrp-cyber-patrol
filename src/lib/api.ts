import type {
  ComplaintRecord,
  DomainIntelRecord,
  EvalSummary,
  EvidenceRecord,
  ExtractedIndicator,
  MonitoringAlert,
  NoticeRecord,
  QuarantineRecord,
  ScoringRulesConfig,
} from '../core/types';

async function jsonRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || data?.detail || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  overview: () =>
    jsonRequest<{
      counts: Record<string, number>;
      indicators_by_type: Array<{ type: string; cnt: number }>;
      risk_distribution: Record<string, number>;
      top_risk_sites: EvidenceRecord[];
    }>('/api/overview'),

  complaints: () =>
    jsonRequest<{ complaints: ComplaintRecord[]; quarantine: QuarantineRecord[] }>('/api/complaints'),

  ingestFile: async (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return jsonRequest<{
      filename: string;
      detected_columns: Record<string, string | null>;
      total_rows: number;
      ingested: number;
      quarantined: number;
    }>('/api/ingest', { method: 'POST', body: fd });
  },

  indicators: (type?: string, q?: string) => {
    const params = new URLSearchParams();
    if (type) params.set('type', type);
    if (q) params.set('q', q);
    const qs = params.toString();
    return jsonRequest<{ indicators: ExtractedIndicator[]; counts: Array<{ type: string; cnt: number }> }>(
      `/api/indicators${qs ? `?${qs}` : ''}`,
    );
  },

  runExtraction: (useOllama: boolean) =>
    jsonRequest<{ complaints_processed: number; indicators_extracted: number; ollama_status: string }>(
      '/api/extract',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ use_ollama: useOllama }),
      },
    ),

  evidence: () => jsonRequest<{ evidence: EvidenceRecord[] }>('/api/evidence'),

  analyzeSite: (url: string, complaintId: string) =>
    jsonRequest<{ evidence: EvidenceRecord }>('/api/sites/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, complaint_id: complaintId }),
    }),

  domains: () => jsonRequest<{ domains: DomainIntelRecord[] }>('/api/domains'),

  refreshDomain: (domain: string) =>
    jsonRequest<{ domain: DomainIntelRecord }>(`/api/domains/${encodeURIComponent(domain)}/refresh`, {
      method: 'POST',
    }),

  getScoringRules: () => jsonRequest<ScoringRulesConfig>('/api/scoring-rules'),

  saveScoringRules: (rules: ScoringRulesConfig) =>
    jsonRequest<{ saved: boolean; config: ScoringRulesConfig; evidence: EvidenceRecord[] }>(
      '/api/scoring-rules',
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(rules),
      },
    ),

  verifySite: (
    id: string,
    payload: {
      status: string;
      category: string;
      verified_by: string;
      remarks: string;
      supporting_evidence: string;
    },
  ) =>
    jsonRequest<{ saved: boolean; evidence: EvidenceRecord }>(`/api/sites/${encodeURIComponent(id)}/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  notices: () => jsonRequest<{ notices: NoticeRecord[]; template: string }>('/api/notices'),

  saveNoticeTemplate: (template: string) =>
    jsonRequest<{ saved: boolean }>('/api/notices/template', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ template }),
    }),

  generateNotice: (evidenceId: string, customTemplate?: string) =>
    jsonRequest<{ notice: NoticeRecord }>('/api/notices/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ evidence_id: evidenceId, custom_template: customTemplate }),
    }),

  monitoring: () =>
    jsonRequest<{ alerts: MonitoringAlert[]; schedule: { enabled: boolean; interval_minutes: number } }>(
      '/api/monitoring',
    ),

  runMonitoring: () =>
    jsonRequest<{ checked_domains: number; new_alerts: MonitoringAlert[]; alerts: MonitoringAlert[] }>(
      '/api/monitoring/run',
      { method: 'POST' },
    ),

  evalSummary: () => jsonRequest<EvalSummary>('/api/tests/summary'),

  config: () => jsonRequest<Record<string, any>>('/api/config'),

  saveConfig: (cfg: Record<string, any>) =>
    jsonRequest<{ saved: boolean; config: Record<string, any> }>('/api/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cfg),
    }),
};

export function formatUtc(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
}

export function riskTextColor(level?: string): string {
  if (level === 'Critical') return 'text-red-700 font-semibold';
  if (level === 'High') return 'text-amber-700 font-semibold';
  if (level === 'Medium') return 'text-blue-700 font-medium';
  return 'text-emerald-700 font-medium';
}

export function humanDecisionLabel(status?: string): string {
  const map: Record<string, string> = {
    pending: 'Pending review',
    accepted: 'Accepted',
    modified: 'Modified',
    rejected: 'Rejected',
    requires_examination: 'Requires examination',
    benign: 'Benign / false positive',
  };
  return map[status || 'pending'] || status || 'Pending review';
}
