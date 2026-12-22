import { useState } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import type { MonitoringAlert } from '../core/types';
import { api, formatUtc } from '../lib/api';

interface MonitoringViewProps {
  alerts: MonitoringAlert[];
  schedule: { enabled: boolean; interval_minutes: number };
  onUpdated: () => void;
}

export function MonitoringView({ alerts, schedule, onUpdated }: MonitoringViewProps) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const handleRun = async () => {
    setBusy(true);
    setMsg('');
    try {
      const res = await api.runMonitoring();
      setMsg(
        `Re-checked ${res.checked_domains} stored domains and recorded ${res.new_alerts.length} new change alert(s).`,
      );
      onUpdated();
    } catch (err: any) {
      setMsg(err?.message || 'Monitoring run failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Scheduled monitoring &amp; exports
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Tracks IP, DNS, hosting, registrar, SSL certificate, content, payment gateway, and blacklist changes. Interval:{' '}
            <span className="font-mono text-slate-900">{schedule.interval_minutes} min</span> ({schedule.enabled ? 'enabled' : 'paused'}).
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <a
            href="/api/export/csv"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </a>
          <a
            href="/api/export/xlsx"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            Export XLSX
          </a>
          <button
            type="button"
            onClick={handleRun}
            disabled={busy}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} />
            {busy ? 'Checking...' : 'Run re-check'}
          </button>
        </div>
      </div>

      {msg && (
        <div className="bg-white border border-slate-200 rounded-lg px-4 py-2.5 text-xs text-slate-700">
          {msg}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs font-medium text-slate-500 border-b border-slate-200">
              <tr>
                <th className="text-left px-4 py-2.5">Alert ID</th>
                <th className="text-left px-4 py-2.5">Domain</th>
                <th className="text-left px-4 py-2.5">Change detected</th>
                <th className="text-left px-4 py-2.5">Previous value</th>
                <th className="text-left px-4 py-2.5">New value</th>
                <th className="text-left px-4 py-2.5">Severity</th>
                <th className="text-left px-4 py-2.5 whitespace-nowrap">Detected UTC</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {alerts.map((a) => (
                <tr key={a.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs text-slate-900">{a.id}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-800">{a.domain}</td>
                  <td className="px-4 py-3 text-xs text-slate-800">{a.change_type}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">{a.previous_value}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-900">{a.new_value}</td>
                  <td className={`px-4 py-3 text-xs font-semibold capitalize ${a.severity === 'critical' ? 'text-red-700' : a.severity === 'high' ? 'text-amber-700' : 'text-blue-700'}`}>
                    {a.severity}
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-slate-500 whitespace-nowrap tabular-nums">
                    {formatUtc(a.detected_at)}
                  </td>
                </tr>
              ))}
              {alerts.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-sm text-slate-500">
                    No monitoring alerts recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
