import { useMemo, useState } from 'react';
import { Save } from 'lucide-react';
import { computeRiskScore } from '../core/engine';
import type { DomainIntelRecord, EvidenceRecord, ScoringRulesConfig } from '../core/types';
import { api, riskTextColor } from '../lib/api';

interface ScoringViewProps {
  evidence: EvidenceRecord[];
  domains: DomainIntelRecord[];
  rulesConfig: ScoringRulesConfig;
  onSaved: (next: ScoringRulesConfig, updatedEvidence: EvidenceRecord[]) => void;
}

export function ScoringView({ evidence, domains, rulesConfig, onSaved }: ScoringViewProps) {
  const [draft, setDraft] = useState<ScoringRulesConfig>(rulesConfig);
  const [selectedId, setSelectedId] = useState<string>(evidence[0]?.id || '');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

  const intelMap = useMemo(() => new Map(domains.map((d) => [d.domain, d])), [domains]);

  // Live recomputed scores from draft weights right in the UI!
  const liveScores = useMemo(() => {
    return evidence.map((ev) => ({
      evidence: ev,
      score: computeRiskScore(ev, intelMap.get(ev.domain), draft),
    }));
  }, [evidence, intelMap, draft]);

  const active = liveScores.find((x) => x.evidence.id === selectedId) || liveScores[0] || null;

  const updateWeight = (ruleId: string, weight: number) => {
    setDraft((prev) => ({
      ...prev,
      rules: prev.rules.map((r) => (r.id === ruleId ? { ...r, weight } : r)),
    }));
    setNotice('Unsaved weight changes — scores previewing live.');
  };

  const handleSave = async () => {
    setSaving(true);
    setNotice('');
    try {
      const res = await api.saveScoringRules(draft);
      onSaved(res.config, res.evidence);
      setNotice('Saved scoring_rules.yaml and recomputed all stored scores.');
    } catch (err: any) {
      setNotice(err?.message || 'Failed to save rules.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Payment signals &amp; scoring rules
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Adjust weights from <span className="font-mono text-slate-800">scoring_rules.yaml</span> to preview scores live. Single categories are capped at{' '}
            <span className="font-mono">{Math.round((draft.max_category_share || 0.3) * 100)}%</span> of total raw weight.
          </p>
        </div>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Saving...' : 'Save weights to YAML'}
        </button>
      </div>

      {notice && (
        <div className="bg-white border border-slate-200 rounded-lg px-4 py-2.5 text-xs text-slate-700">
          {notice}
        </div>
      )}

      {/* Live Preview Table + Breakdown */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 text-xs font-semibold text-slate-700">
            Live scored sites &amp; detected payment methods
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs font-medium text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="text-left px-4 py-2.5">Domain</th>
                  <th className="text-left px-4 py-2.5">Payment methods</th>
                  <th className="text-right px-4 py-2.5">Flags</th>
                  <th className="text-right px-4 py-2.5">Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {liveScores.map(({ evidence: ev, score }) => (
                  <tr
                    key={ev.id}
                    onClick={() => setSelectedId(ev.id)}
                    className={`cursor-pointer ${active?.evidence.id === ev.id ? 'bg-blue-50/70' : 'hover:bg-slate-50'}`}
                  >
                    <td className="px-4 py-3 font-mono text-xs text-slate-900">{ev.domain}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {score.payment_methods.length > 0 ? score.payment_methods.join(' · ') : 'None detected'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-slate-700 tabular-nums">
                      {score.red_flags_triggered}/{score.applicable_criteria}
                    </td>
                    <td className={`px-4 py-3 text-right font-mono text-xs tabular-nums ${riskTextColor(score.risk_level)}`}>
                      {score.red_flag_percentage}% · {score.risk_level}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          {active ? (
            <>
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-sm font-semibold font-mono text-slate-900 truncate">
                  {active.evidence.domain}
                </h2>
                <span className={`font-mono text-sm tabular-nums ${riskTextColor(active.score.risk_level)}`}>
                  {active.score.red_flag_percentage}% ({active.score.risk_level})
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs border-y border-slate-100 py-3">
                <div>
                  <span className="text-slate-500 block">Weighted score</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {active.score.weighted_score}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Per-category cap (30%)</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {active.score.category_cap} pts max
                  </span>
                </div>
              </div>
              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-600">Category contribution (capped vs raw)</div>
                {(['domain', 'content', 'payment', 'intelligence'] as const).map((cat) => {
                  const raw = active.score.category_totals_raw[cat] || 0;
                  const capped = active.score.category_totals_capped[cat] || 0;
                  const pct = Math.min(100, (capped / (active.score.category_cap || 1)) * 100);
                  return (
                    <div key={cat} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="capitalize text-slate-700">{cat}</span>
                        <span className="font-mono tabular-nums text-slate-600">
                          {capped} pts {raw > capped ? `(capped from ${raw})` : ''}
                        </span>
                      </div>
                      <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div className="h-full bg-slate-900 rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="space-y-1.5 pt-1">
                <div className="text-xs font-medium text-slate-600">Triggered reasons ({active.score.reasons.length})</div>
                <ul className="space-y-1.5 max-h-48 overflow-y-auto text-xs">
                  {active.score.reasons.map((r) => (
                    <li key={r.id} className="flex justify-between gap-3 border-b border-slate-100 pb-1.5">
                      <span className="text-slate-700">
                        {r.name} <span className="text-slate-400">· {r.category}</span>
                      </span>
                      <span className="font-mono text-slate-900 tabular-nums shrink-0">+{r.weight}</span>
                    </li>
                  ))}
                  {active.score.reasons.length === 0 && (
                    <li className="text-slate-500">No risk rules triggered for this site.</li>
                  )}
                </ul>
              </div>
            </>
          ) : (
            <div className="text-sm text-slate-500">No sites available to score.</div>
          )}
        </section>
      </div>

      {/* Editable scoring_rules.yaml weights */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Rule weights editor</h2>
          <label className="flex items-center gap-2 text-xs text-slate-600">
            Category cap share
            <input
              type="number"
              step="0.05"
              min="0.1"
              max="1"
              value={draft.max_category_share}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  max_category_share: Math.max(0.1, Math.min(1, Number(e.target.value) || 0.3)),
                }))
              }
              className="w-16 px-2 py-1 font-mono text-xs border border-slate-300 rounded"
            />
          </label>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 md:gap-x-6 p-5 gap-y-4">
          {draft.rules.map((rule) => (
            <div key={rule.id} className="flex items-center justify-between gap-4 border-b border-slate-100 pb-3">
              <div className="min-w-0">
                <div className="text-xs font-medium text-slate-900">{rule.name}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  <span className="capitalize">{rule.category}</span> · {rule.description}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <input
                  type="range"
                  min={0}
                  max={40}
                  value={rule.weight}
                  onChange={(e) => updateWeight(rule.id, Number(e.target.value))}
                  aria-label={`Weight for ${rule.name}`}
                  className="w-20 accent-slate-900"
                />
                <span className="w-7 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                  {rule.weight}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
