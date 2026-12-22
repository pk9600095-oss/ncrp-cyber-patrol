import { useState, type ChangeEvent } from 'react';
import { Download, Upload } from 'lucide-react';
import type { ComplaintRecord, QuarantineRecord } from '../core/types';
import { api, formatUtc } from '../lib/api';

interface IngestionViewProps {
  complaints: ComplaintRecord[];
  quarantine: QuarantineRecord[];
  onChanged: () => void;
}

export function IngestionView({ complaints, quarantine, onChanged }: IngestionViewProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{
    filename: string;
    total_rows: number;
    ingested: number;
    quarantined: number;
    detected_columns: Record<string, string | null>;
  } | null>(null);
  const [activeList, setActiveList] = useState<'complaints' | 'quarantine'>('complaints');

  const handleUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const res = await api.ingestFile(file);
      setResult(res);
      onChanged();
    } catch (err: any) {
      setError(err?.message || 'Upload failed.');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Complaint ingestion
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Upload NCRP XLSX or CSV exports. Columns are auto-detected and malformed rows are routed to quarantine.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <a
            href="/api/sample-csv"
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            Sample CSV
          </a>
          <label className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0">
            <Upload className="w-4 h-4" />
            {busy ? 'Processing...' : 'Upload XLSX / CSV'}
            <input
              type="file"
              accept=".csv,.xlsx,.xls"
              onChange={handleUpload}
              disabled={busy}
              className="sr-only"
              aria-label="Upload NCRP CSV or XLSX file"
            />
          </label>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-800 text-sm rounded-lg px-4 py-3" role="alert">
          {error}
        </div>
      )}

      {result && (
        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-2">
          <div className="text-sm font-semibold text-slate-900">
            Imported {result.filename}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 font-mono tabular-nums">
            <span>Rows: {result.total_rows}</span>
            <span aria-hidden="true">·</span>
            <span className="text-emerald-700 font-medium">Ingested: {result.ingested}</span>
            <span aria-hidden="true">·</span>
            <span className="text-amber-700 font-medium">Quarantined: {result.quarantined}</span>
          </div>
          <div className="text-xs text-slate-500">
            Detected narrative column:{' '}
            <span className="font-mono text-slate-800">
              {result.detected_columns.crime_info || 'not detected'}
            </span>
            {' · '}ID column:{' '}
            <span className="font-mono text-slate-800">
              {result.detected_columns.acknowledgement_no || 'auto-generated'}
            </span>
          </div>
        </div>
      )}

      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setActiveList('complaints')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
            activeList === 'complaints' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Complaints ({complaints.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveList('quarantine')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
            activeList === 'quarantine' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Quarantine ({quarantine.length})
        </button>
      </div>

      {activeList === 'complaints' ? (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs font-medium text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="text-left px-4 py-2.5 whitespace-nowrap">Complaint ID</th>
                  <th className="text-left px-4 py-2.5 whitespace-nowrap">State</th>
                  <th className="text-left px-4 py-2.5 whitespace-nowrap">Category</th>
                  <th className="text-right px-4 py-2.5 whitespace-nowrap">Amount (INR)</th>
                  <th className="text-left px-4 py-2.5">Crime Additional Information</th>
                  <th className="text-left px-4 py-2.5 whitespace-nowrap">Ingested</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {complaints.map((c) => (
                  <tr key={c.complaint_id} className="hover:bg-slate-50 align-top">
                    <td className="px-4 py-3 font-mono text-xs text-slate-900 whitespace-nowrap">{c.complaint_id}</td>
                    <td className="px-4 py-3 text-xs text-slate-700 whitespace-nowrap">{c.state}</td>
                    <td className="px-4 py-3 text-xs text-slate-700 whitespace-nowrap">{c.sub_category || c.category}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-slate-800 tabular-nums whitespace-nowrap">
                      {c.amount_lost || '—'}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700 max-w-lg leading-relaxed">{c.crime_info}</td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-500 whitespace-nowrap tabular-nums">
                      {formatUtc(c.ingested_at)}
                    </td>
                  </tr>
                ))}
                {complaints.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-500">
                      No complaints ingested yet. Download the sample CSV and upload it above.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs font-medium text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="text-left px-4 py-2.5">Source file</th>
                  <th className="text-right px-4 py-2.5">Row</th>
                  <th className="text-left px-4 py-2.5">Reason skipped</th>
                  <th className="text-left px-4 py-2.5">Raw payload</th>
                  <th className="text-left px-4 py-2.5 whitespace-nowrap">Quarantined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {quarantine.map((q) => (
                  <tr key={q.id} className="hover:bg-slate-50 align-top">
                    <td className="px-4 py-3 font-mono text-xs text-slate-900">{q.source_file}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-slate-700 tabular-nums">{q.row_number}</td>
                    <td className="px-4 py-3 text-xs text-amber-800 font-medium">{q.reason}</td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-600 max-w-md break-all">{q.raw_json}</td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-500 whitespace-nowrap tabular-nums">
                      {formatUtc(q.quarantined_at)}
                    </td>
                  </tr>
                ))}
                {quarantine.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-500">
                      No malformed rows quarantined.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
