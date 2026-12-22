import { useState } from 'react';
import { Play } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { EvalSummary } from '../core/types';
import { api } from '../lib/api';

interface EvaluationViewProps {
  initialSummary: EvalSummary | null;
}

export function EvaluationView({ initialSummary }: EvaluationViewProps) {
  const [summary, setSummary] = useState<EvalSummary | null>(initialSummary);
  const [busy, setBusy] = useState(false);

  const runBenchmark = async () => {
    setBusy(true);
    try {
      const data = await api.evalSummary();
      setSummary(data);
    } finally {
      setBusy(false);
    }
  };

  const chartData =
    summary?.per_type.map((m) => ({
      name: m.type.replaceAll('_', ' '),
      Precision: m.precision,
      Recall: m.recall,
    })) || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Extraction benchmark (50 labeled rows)
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Runs the extraction engine against <span className="font-mono text-slate-800">tests/labeled_complaints.json</span> and reports precision, recall, and false positives per type.
          </p>
        </div>
        <button
          type="button"
          onClick={runBenchmark}
          disabled={busy}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0"
        >
          <Play className="w-4 h-4" />
          {busy ? 'Evaluating...' : 'Run 50-row test'}
        </button>
      </div>

      {summary && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            {[
              ['Labeled rows', summary.total_cases],
              ['True positives', summary.overall.tp],
              ['False positives', summary.overall.fp],
              ['Precision', `${summary.overall.precision}%`],
              ['Recall', `${summary.overall.recall}%`],
            ].map(([label, val]) => (
              <div key={String(label)} className="bg-white border border-slate-200 rounded-lg p-4">
                <div className="text-xs text-slate-500">{label}</div>
                <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900">{val}</div>
              </div>
            ))}
          </div>

          <section className="bg-white border border-slate-200 rounded-lg p-5">
            <h2 className="text-sm font-semibold text-slate-900 mb-3">Precision &amp; recall by indicator type</h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 28 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="name" angle={-20} textAnchor="end" height={54} tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#475569' }} />
                  <Tooltip contentStyle={{ borderRadius: 6, borderColor: '#CBD5E1', fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="Precision" fill="#0F172A" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="Recall" fill="#1D4ED8" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs font-medium text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="text-left px-4 py-2.5">Indicator type</th>
                    <th className="text-right px-4 py-2.5">TP</th>
                    <th className="text-right px-4 py-2.5">FP</th>
                    <th className="text-right px-4 py-2.5">FN</th>
                    <th className="text-right px-4 py-2.5">Precision</th>
                    <th className="text-right px-4 py-2.5">Recall</th>
                    <th className="text-right px-4 py-2.5">F1</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {summary.per_type.map((row) => (
                    <tr key={row.type} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-mono text-xs text-slate-900">{row.type}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums">{row.tp}</td>
                      <td className={`px-4 py-2.5 text-right font-mono text-xs tabular-nums ${row.fp > 0 ? 'text-amber-700 font-semibold' : ''}`}>
                        {row.fp}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums">{row.fn}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums">{row.precision}%</td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums">{row.recall}%</td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs font-semibold tabular-nums">{row.f1}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {summary.sample_false_positives.length > 0 && (
            <section className="bg-white border border-slate-200 rounded-lg p-5">
              <h2 className="text-sm font-semibold text-slate-900 mb-2">False positives detected</h2>
              <ul className="space-y-1.5 text-xs font-mono text-slate-700">
                {summary.sample_false_positives.map((fp, i) => (
                  <li key={i}>
                    {fp.complaint_id} · {fp.type} · {fp.value}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
