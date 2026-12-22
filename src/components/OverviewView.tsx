import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { EvidenceRecord } from '../core/types';
import { humanDecisionLabel, riskTextColor } from '../lib/api';

interface OverviewViewProps {
  counts: Record<string, number>;
  indicatorsByType: Array<{ type: string; cnt: number }>;
  riskDistribution: Record<string, number>;
  topRiskSites: EvidenceRecord[];
  onNavigate: (tab: string) => void;
}

const RISK_COLORS: Record<string, string> = {
  Low: '#15803D',
  Medium: '#1D4ED8',
  High: '#B45309',
  Critical: '#B91C1C',
};

export function OverviewView({
  counts,
  indicatorsByType,
  riskDistribution,
  topRiskSites,
  onNavigate,
}: OverviewViewProps) {
  const riskData = ['Critical', 'High', 'Medium', 'Low'].map((name) => ({
    name,
    count: riskDistribution[name] || 0,
    color: RISK_COLORS[name],
  }));

  const typeData = indicatorsByType
    .slice(0, 8)
    .map((item) => ({
      name: item.type.replaceAll('_', ' '),
      count: item.cnt,
    }));

  const stats = [
    { label: 'Complaints ingested', value: counts.complaints || 0, note: `${counts.quarantine || 0} quarantined`, target: 'ingestion' },
    { label: 'Indicators extracted', value: counts.indicators || 0, note: '11 pattern types', target: 'indicators' },
    { label: 'Evidence captured', value: counts.evidence || 0, note: `${counts.verified || 0} human verified`, target: 'evidence' },
    { label: 'Pending verification', value: counts.pending_verification || 0, note: 'Required before notice', target: 'verification' },
    { label: 'Change alerts', value: counts.alerts || 0, note: `${counts.notices || 0} notices drafted`, target: 'monitoring' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Cyber patrol operations
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Offline-first NCRP complaint processing, evidence integrity ledger, and Section 79(3)(b) takedown workflow.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('ingestion')}
            className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            Upload complaint file
          </button>
          <button
            type="button"
            onClick={() => onNavigate('verification')}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            Review queue
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {stats.map((s, idx) => (
          <button
            key={s.label}
            type="button"
            onClick={() => onNavigate(s.target)}
            className={`text-left bg-white border border-slate-200 rounded-lg p-4 hover:border-slate-300 transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 ${
              idx === stats.length - 1 ? 'col-span-2 lg:col-span-1' : ''
            }`}
          >
            <div className="text-xs font-medium text-slate-500">{s.label}</div>
            <div className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums font-mono">
              {s.value}
            </div>
            <div className="mt-1 text-xs text-slate-500">{s.note}</div>
          </button>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Risk severity distribution</h2>
            <span className="text-xs text-slate-500">30% per-category cap active</span>
          </div>
          <div className="h-60 mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={riskData} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                <Tooltip
                  cursor={{ fill: '#F1F5F9' }}
                  contentStyle={{ borderRadius: 6, borderColor: '#CBD5E1', fontSize: 12 }}
                />
                <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={48}>
                  {riskData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Extracted indicators by type</h2>
            <span className="text-xs text-slate-500">Regex + optional Ollama</span>
          </div>
          <div className="h-60 mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={typeData} layout="vertical" margin={{ top: 4, right: 16, left: 6, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="name" width={126} tick={{ fontSize: 11, fill: '#334155' }} axisLine={false} tickLine={false} />
                <Tooltip
                  cursor={{ fill: '#F1F5F9' }}
                  contentStyle={{ borderRadius: 6, borderColor: '#CBD5E1', fontSize: 12 }}
                />
                <Bar dataKey="count" fill="#1E3A8A" radius={[0, 4, 4, 0]} maxBarSize={20} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Priority Sites Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">Highest-risk captured sites</h2>
          <button
            type="button"
            onClick={() => onNavigate('evidence')}
            className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
          >
            Open evidence ledger
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs font-medium text-slate-500 border-b border-slate-200">
              <tr>
                <th className="text-left px-5 py-2.5">Domain</th>
                <th className="text-left px-4 py-2.5">AI recommendation</th>
                <th className="text-left px-4 py-2.5">Verification</th>
                <th className="text-right px-4 py-2.5">Flags</th>
                <th className="text-right px-5 py-2.5">Risk score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {topRiskSites.map((site) => (
                <tr key={site.id} className="hover:bg-slate-50">
                  <td className="px-5 py-3 font-mono text-xs text-slate-900">{site.domain}</td>
                  <td className="px-4 py-3 text-slate-700 capitalize">{site.ai_category}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {humanDecisionLabel(site.verification_status)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-slate-700 tabular-nums">
                    {site.scoring?.red_flags_triggered ?? 0}/{site.scoring?.applicable_criteria ?? 0}
                  </td>
                  <td className={`px-5 py-3 text-right font-mono text-xs tabular-nums ${riskTextColor(site.scoring?.risk_level)}`}>
                    {site.scoring?.red_flag_percentage ?? 0}% · {site.scoring?.risk_level ?? 'Low'}
                  </td>
                </tr>
              ))}
              {topRiskSites.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-sm text-slate-500">
                    No captured sites yet. Analyze a reported URL from the Evidence section.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
