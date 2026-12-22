import { useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import { INDICATOR_TYPES, type ExtractedIndicator } from '../core/types';
import { api } from '../lib/api';

interface IndicatorsViewProps {
  indicators: ExtractedIndicator[];
  counts: Array<{ type: string; cnt: number }>;
  filterType: string;
  searchQuery: string;
  onFilterChange: (type: string, q: string) => void;
  onExtracted: () => void;
}

export function IndicatorsView({
  indicators,
  counts,
  filterType,
  searchQuery,
  onFilterChange,
  onExtracted,
}: IndicatorsViewProps) {
  const [useOllama, setUseOllama] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const handleRun = async () => {
    setBusy(true);
    setMessage('');
    try {
      const res = await api.runExtraction(useOllama);
      setMessage(
        `Processed ${res.complaints_processed} complaints and extracted ${res.indicators_extracted} indicators (Ollama: ${res.ollama_status}).`,
      );
      onExtracted();
    } catch (err: any) {
      setMessage(err?.message || 'Extraction failed.');
    } finally {
      setBusy(false);
    }
  };

  const countMap = new Map(counts.map((c) => [c.type, c.cnt]));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Extracted indicators
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Two-stage pipeline: deterministic regex patterns followed by optional local Ollama contextual extraction.
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer whitespace-nowrap">
            <input
              type="checkbox"
              checked={useOllama}
              onChange={(e) => setUseOllama(e.target.checked)}
              className="rounded border-slate-300"
            />
            Stage 2: Ollama
          </label>
          <button
            type="button"
            onClick={handleRun}
            disabled={busy}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} />
            {busy ? 'Extracting...' : 'Run extraction'}
          </button>
        </div>
      </div>

      {message && (
        <div className="bg-white border border-slate-200 rounded-lg px-4 py-2.5 text-xs text-slate-700">
          {message}
        </div>
      )}

      {/* Search & type filter */}
      <div className="space-y-3">
        <div className="relative max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onFilterChange(filterType, e.target.value)}
            placeholder="Search indicator or complaint ID"
            aria-label="Search extracted indicators"
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onFilterChange('', searchQuery)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
              filterType === ''
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
            }`}
          >
            All ({counts.reduce((a, b) => a + b.cnt, 0)})
          </button>
          {INDICATOR_TYPES.map((t) => {
            const c = countMap.get(t) || 0;
            return (
              <button
                key={t}
                type="button"
                onClick={() => onFilterChange(t, searchQuery)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  filterType === t
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                }`}
              >
                {t.replaceAll('_', ' ')} ({c})
              </button>
            );
          })}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs font-medium text-slate-500 border-b border-slate-200">
              <tr>
                <th className="text-left px-4 py-2.5">Type</th>
                <th className="text-left px-4 py-2.5">Raw value</th>
                <th className="text-left px-4 py-2.5">Normalized value</th>
                <th className="text-left px-4 py-2.5">Confidence</th>
                <th className="text-left px-4 py-2.5">Stage</th>
                <th className="text-left px-4 py-2.5 whitespace-nowrap">Source complaint</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {indicators.map((item, idx) => (
                <tr key={`${item.complaint_id}-${item.type}-${item.normalized_value}-${idx}`} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 text-xs font-medium text-slate-800 whitespace-nowrap">
                    {item.type.replaceAll('_', ' ')}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-xs text-slate-900 break-all">{item.raw_value}</td>
                  <td className="px-4 py-2.5 font-mono text-xs text-slate-600 break-all">{item.normalized_value}</td>
                  <td className="px-4 py-2.5 text-xs capitalize text-slate-700">{item.confidence}</td>
                  <td className="px-4 py-2.5 text-xs text-slate-600">{item.source_stage}</td>
                  <td className="px-4 py-2.5 font-mono text-xs text-slate-700 whitespace-nowrap">{item.complaint_id}</td>
                </tr>
              ))}
              {indicators.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-500">
                    No indicators match the active filter.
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
