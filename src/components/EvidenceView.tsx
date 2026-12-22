import { useState, type FormEvent } from 'react';
import { Globe, Lock } from 'lucide-react';
import type { EvidenceRecord } from '../core/types';
import { api, formatUtc, riskTextColor } from '../lib/api';

interface EvidenceViewProps {
  evidence: EvidenceRecord[];
  onAdded: () => void;
}

export function EvidenceView({ evidence, onAdded }: EvidenceViewProps) {
  const [urlInput, setUrlInput] = useState('');
  const [complaintId, setComplaintId] = useState('NCRP-2026-1001');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState<string>(evidence[0]?.id || '');

  const selected = evidence.find((e) => e.id === selectedId) || evidence[0] || null;

  const handleAnalyze = async (e: FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim()) return;
    setBusy(true);
    setError('');
    try {
      const res = await api.analyzeSite(urlInput.trim(), complaintId.trim() || 'MANUAL-PATROL');
      setUrlInput('');
      setSelectedId(res.evidence.id);
      onAdded();
    } catch (err: any) {
      setError(err?.message || 'Site analysis failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Evidence ledger &amp; site analysis
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Captures screenshot artifacts with SHA-256 integrity hashes, redirect chains, failure classification, and interactive surface flags.
        </p>
      </div>

      {/* Capture form */}
      <form
        onSubmit={handleAnalyze}
        className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col gap-3 md:flex-row md:items-end"
      >
        <div className="flex-1 min-w-0">
          <label htmlFor="analyze-url" className="block text-xs font-medium text-slate-700 mb-1">
            Target URL
          </label>
          <input
            id="analyze-url"
            type="url"
            required
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="https://example-phish.xyz/login"
            className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          />
        </div>
        <div className="w-full md:w-44">
          <label htmlFor="analyze-cmp" className="block text-xs font-medium text-slate-700 mb-1">
            Complaint ID
          </label>
          <input
            id="analyze-cmp"
            type="text"
            value={complaintId}
            onChange={(e) => setComplaintId(e.target.value)}
            className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          />
        </div>
        <button
          type="submit"
          disabled={busy}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0"
        >
          <Globe className="w-4 h-4" />
          {busy ? 'Capturing...' : 'Capture evidence'}
        </button>
      </form>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-800 text-sm rounded-lg px-4 py-3" role="alert">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Table */}
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs font-medium text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="text-left px-4 py-2.5">Evidence ID</th>
                  <th className="text-left px-4 py-2.5">Domain</th>
                  <th className="text-left px-4 py-2.5">Status / failure</th>
                  <th className="text-right px-4 py-2.5">Risk</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {evidence.map((ev) => {
                  const isActive = selected?.id === ev.id;
                  return (
                    <tr
                      key={ev.id}
                      onClick={() => setSelectedId(ev.id)}
                      className={`cursor-pointer transition-colors ${isActive ? 'bg-blue-50/70' : 'hover:bg-slate-50'}`}
                    >
                      <td className="px-4 py-3 font-mono text-xs text-slate-900 whitespace-nowrap">{ev.id}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-800">{ev.domain}</td>
                      <td className="px-4 py-3 text-xs">
                        {ev.failure_reason ? (
                          <span className="text-red-700 font-medium">{ev.failure_reason}</span>
                        ) : (
                          <span className="text-emerald-700 font-mono">HTTP {ev.http_status}</span>
                        )}
                      </td>
                      <td className={`px-4 py-3 text-right font-mono text-xs tabular-nums ${riskTextColor(ev.scoring?.risk_level)}`}>
                        {ev.scoring?.red_flag_percentage ?? 0}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Read-only Evidence Viewer */}
        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden">
          {selected ? (
            <>
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Lock className="w-4 h-4 text-slate-500" />
                  Read-only evidence record
                </div>
                <span className="font-mono text-xs text-slate-500">{selected.id}</span>
              </div>
              <div className="p-5 space-y-4">
                <div className="rounded-md overflow-hidden border border-slate-200 bg-slate-100">
                  <img
                    src={selected.screenshot_path}
                    alt={`Evidence snapshot of ${selected.domain}`}
                    className="w-full h-auto block"
                    referrerPolicy="no-referrer"
                  />
                </div>
                <dl className="space-y-2.5 text-xs">
                  <div>
                    <dt className="text-slate-500">Original URL</dt>
                    <dd className="font-mono text-slate-900 break-all mt-0.5">{selected.original_url}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Final redirected URL</dt>
                    <dd className="font-mono text-slate-900 break-all mt-0.5">{selected.final_url}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">SHA-256 hash</dt>
                    <dd className="font-mono text-[11px] text-slate-800 break-all bg-slate-50 border border-slate-200 rounded px-2.5 py-1.5 mt-0.5">
                      {selected.sha256_hash}
                    </dd>
                  </div>
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div>
                      <dt className="text-slate-500">Captured UTC</dt>
                      <dd className="font-mono text-slate-800 mt-0.5 tabular-nums">{formatUtc(selected.captured_at)}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Status / reason</dt>
                      <dd className="text-slate-900 mt-0.5">
                        {selected.failure_reason || `HTTP ${selected.http_status}`}
                      </dd>
                    </div>
                  </div>
                  <div>
                    <dt className="text-slate-500">Detected surfaces</dt>
                    <dd className="text-slate-800 mt-0.5">
                      Form: {selected.has_form ? 'Yes' : 'No'} · Login: {selected.has_login ? 'Yes' : 'No'} · Payment:{' '}
                      {selected.has_payment ? 'Yes' : 'No'} · Contact: {selected.has_contact ? 'Yes' : 'No'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Extracted visible text</dt>
                    <dd className="text-slate-700 leading-relaxed mt-0.5 bg-slate-50 border border-slate-200 rounded p-2.5 max-h-32 overflow-y-auto">
                      {selected.visible_text || 'No visible text captured.'}
                    </dd>
                  </div>
                </dl>
              </div>
            </>
          ) : (
            <div className="p-8 text-center text-sm text-slate-500">
              Select an evidence row to inspect its snapshot and SHA-256 hash.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
