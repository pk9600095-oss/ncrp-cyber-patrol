import { useEffect, useState, type FormEvent } from 'react';
import { SITE_CATEGORIES, type EvidenceRecord, type VerificationDecision } from '../core/types';
import { api, formatUtc, humanDecisionLabel, riskTextColor } from '../lib/api';

interface VerificationViewProps {
  evidence: EvidenceRecord[];
  onVerified: () => void;
}

const DECISIONS: Array<{ value: VerificationDecision; label: string }> = [
  { value: 'accepted', label: 'Accept AI recommendation' },
  { value: 'modified', label: 'Modify category' },
  { value: 'requires_examination', label: 'Requires further examination' },
  { value: 'benign', label: 'Benign / false positive' },
  { value: 'rejected', label: 'Reject finding' },
];

export function VerificationView({ evidence, onVerified }: VerificationViewProps) {
  const [selectedId, setSelectedId] = useState<string>(
    evidence.find((e) => e.verification_status === 'pending')?.id || evidence[0]?.id || '',
  );
  const selected = evidence.find((e) => e.id === selectedId) || evidence[0] || null;

  const [decision, setDecision] = useState<VerificationDecision>('accepted');
  const [category, setCategory] = useState<string>(selected?.verified_category || selected?.ai_category || 'phishing');
  const [verifiedBy, setVerifiedBy] = useState<string>(selected?.verified_by || '');
  const [remarks, setRemarks] = useState<string>(selected?.verification_remarks || '');
  const [supporting, setSupporting] = useState<string>(selected?.supporting_evidence || '');
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!selected) return;
    setDecision(selected.verification_status === 'pending' ? 'accepted' : selected.verification_status);
    setCategory(selected.verified_category || selected.ai_category || 'phishing');
    setVerifiedBy(selected.verified_by || '');
    setRemarks(selected.verification_remarks || '');
    setSupporting(selected.supporting_evidence || '');
    setStatusMsg('');
    setError('');
  }, [selected?.id]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setBusy(true);
    setError('');
    setStatusMsg('');
    try {
      await api.verifySite(selected.id, {
        status: decision,
        category,
        verified_by: verifiedBy,
        remarks,
        supporting_evidence: supporting,
      });
      setStatusMsg(`Verification saved for ${selected.domain}.`);
      onVerified();
    } catch (err: any) {
      setError(err?.message || 'Failed to save verification.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Human verification queue
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Model classifications are recommendations only. Human sign-off is mandatory before any Section 79(3)(b) notice can be generated.
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-6 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs font-medium text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="text-left px-4 py-2.5">Domain</th>
                  <th className="text-left px-4 py-2.5">AI recommendation</th>
                  <th className="text-left px-4 py-2.5">Review state</th>
                  <th className="text-right px-4 py-2.5">Risk</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {evidence.map((ev) => (
                  <tr
                    key={ev.id}
                    onClick={() => setSelectedId(ev.id)}
                    className={`cursor-pointer ${selected?.id === ev.id ? 'bg-blue-50/70' : 'hover:bg-slate-50'}`}
                  >
                    <td className="px-4 py-3 font-mono text-xs text-slate-900">{ev.domain}</td>
                    <td className="px-4 py-3 text-xs text-slate-700 capitalize">{ev.ai_category}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {humanDecisionLabel(ev.verification_status)}
                    </td>
                    <td className={`px-4 py-3 text-right font-mono text-xs tabular-nums ${riskTextColor(ev.scoring?.risk_level)}`}>
                      {ev.scoring?.red_flag_percentage ?? 0}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <section className="xl:col-span-6 bg-white border border-slate-200 rounded-lg p-5">
          {selected ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <div className="text-xs text-slate-500">
                  {selected.id} · Complaint {selected.complaint_id}
                </div>
                <h2 className="text-base font-semibold font-mono text-slate-900 mt-0.5">{selected.domain}</h2>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-md p-3.5 text-xs space-y-1">
                <div className="font-semibold text-slate-800">
                  AI Recommendation (advisory only):{' '}
                  <span className="capitalize text-blue-700">{selected.ai_category}</span>
                  {' · '}confidence: {selected.ai_confidence}
                </div>
                <p className="text-slate-600 leading-relaxed">{selected.ai_rationale}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="ver-decision" className="block text-xs font-medium text-slate-700 mb-1">
                    Verification decision
                  </label>
                  <select
                    id="ver-decision"
                    value={decision}
                    onChange={(e) => setDecision(e.target.value as VerificationDecision)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  >
                    {DECISIONS.map((d) => (
                      <option key={d.value} value={d.value}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="ver-category" className="block text-xs font-medium text-slate-700 mb-1">
                    Final verified category
                  </label>
                  <select
                    id="ver-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  >
                    {SITE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="ver-officer" className="block text-xs font-medium text-slate-700 mb-1">
                  Investigating officer / verifier name
                </label>
                <input
                  id="ver-officer"
                  type="text"
                  required
                  value={verifiedBy}
                  onChange={(e) => setVerifiedBy(e.target.value)}
                  placeholder="e.g. Insp. S. Deshmukh"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>

              <div>
                <label htmlFor="ver-remarks" className="block text-xs font-medium text-slate-700 mb-1">
                  Verification remarks
                </label>
                <textarea
                  id="ver-remarks"
                  rows={2}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Document observed fraud indicators or reason for status change."
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>

              <div>
                <label htmlFor="ver-evidence" className="block text-xs font-medium text-slate-700 mb-1">
                  Supporting evidence reference
                </label>
                <input
                  id="ver-evidence"
                  type="text"
                  value={supporting}
                  onChange={(e) => setSupporting(e.target.value)}
                  placeholder="e.g. Bank statement Ref #4412, SMS header, WHOIS log"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>

              {selected.verified_at && (
                <div className="text-xs text-slate-500">
                  Last recorded by {selected.verified_by} on {formatUtc(selected.verified_at)}
                </div>
              )}

              {error && (
                <div className="bg-red-50 border border-red-200 text-red-800 text-xs rounded-md px-3 py-2" role="alert">
                  {error}
                </div>
              )}
              {statusMsg && (
                <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-md px-3 py-2">
                  {statusMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full sm:w-auto px-5 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-60"
              >
                {busy ? 'Saving...' : 'Save human verification'}
              </button>
            </form>
          ) : (
            <div className="text-sm text-slate-500">Select a captured site to verify.</div>
          )}
        </section>
      </div>
    </div>
  );
}
