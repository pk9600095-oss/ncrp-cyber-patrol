import { useState } from 'react';
import { Download, FileText, Save } from 'lucide-react';
import type { EvidenceRecord, NoticeRecord } from '../core/types';
import { api, formatUtc, humanDecisionLabel } from '../lib/api';

interface NoticesViewProps {
  evidence: EvidenceRecord[];
  notices: NoticeRecord[];
  initialTemplate: string;
  onGenerated: () => void;
}

export function NoticesView({ evidence, notices, initialTemplate, onGenerated }: NoticesViewProps) {
  const [selectedId, setSelectedId] = useState<string>(
    evidence.find((e) => e.verification_status === 'accepted' || e.verification_status === 'modified')?.id ||
      evidence[0]?.id ||
      '',
  );
  const [template, setTemplate] = useState<string>(initialTemplate);
  const [preview, setPreview] = useState<NoticeRecord | null>(notices[0] || null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const selected = evidence.find((e) => e.id === selectedId) || null;
  const isVerified =
    selected?.verification_status === 'accepted' || selected?.verification_status === 'modified';

  const handleSaveTemplate = async () => {
    setError('');
    setMsg('');
    try {
      await api.saveNoticeTemplate(template);
      setMsg('Saved Jinja2 notice template to templates/notice_79_3_b.j2.');
    } catch (err: any) {
      setError(err?.message || 'Failed to save template.');
    }
  };

  const handleGenerate = async () => {
    if (!selected) return;
    setBusy(true);
    setError('');
    setMsg('');
    try {
      const res = await api.generateNotice(selected.id, template);
      setPreview(res.notice);
      setMsg(`Generated ${res.notice.notice_id} as DOCX and PDF.`);
      onGenerated();
    } catch (err: any) {
      setError(err?.message || 'Notice generation blocked.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Section 79(3)(b) notice generator
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Generates draft takedown notices as both DOCX and PDF using an editable Jinja2 template. Human verification is strictly enforced.
        </p>
      </div>

      {/* Selector & Gate */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-end">
          <div className="flex-1">
            <label htmlFor="notice-site" className="block text-xs font-medium text-slate-700 mb-1">
              Target captured evidence
            </label>
            <select
              id="notice-site"
              value={selectedId}
              onChange={(e) => {
                setSelectedId(e.target.value);
                setError('');
                setMsg('');
              }}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            >
              {evidence.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.domain} — {humanDecisionLabel(ev.verification_status)} ({ev.id})
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={handleGenerate}
            disabled={busy}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <FileText className="w-4 h-4" />
            {busy ? 'Generating...' : 'Generate DOCX & PDF'}
          </button>
        </div>

        {selected && !isVerified && (
          <div className="bg-amber-50 border border-amber-200 text-amber-900 text-xs rounded-md px-3.5 py-2.5">
            Mandatory human verification has not been completed for <span className="font-mono">{selected.domain}</span> (current state:{' '}
            {humanDecisionLabel(selected.verification_status)}). Complete sign-off in the Verification section before generating a notice.
          </div>
        )}
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-800 text-xs rounded-md px-3.5 py-2.5" role="alert">
            {error}
          </div>
        )}
        {msg && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-md px-3.5 py-2.5">
            {msg}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
        {/* Editable Jinja2 template */}
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Editable Jinja2 template</h2>
            <button
              type="button"
              onClick={handleSaveTemplate}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Save className="w-3.5 h-3.5" />
              Save template
            </button>
          </div>
          <div className="p-4">
            <textarea
              value={template}
              onChange={(e) => setTemplate(e.target.value)}
              rows={18}
              aria-label="Section 79(3)(b) Jinja2 notice template"
              className="w-full p-3 font-mono text-xs leading-relaxed bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>
        </section>

        {/* Rendered Preview & Download */}
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-900">
              {preview ? `Generated notice ${preview.notice_id}` : 'Rendered notice preview'}
            </h2>
            {preview && (
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={preview.docx_path.startsWith('/api/') ? preview.docx_path : `/api/notices/download/${preview.docx_path}`}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded hover:bg-slate-50"
                >
                  <Download className="w-3 h-3" />
                  DOCX
                </a>
                <a
                  href={preview.pdf_path.startsWith('/api/') ? preview.pdf_path : `/api/notices/download/${preview.pdf_path}`}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-slate-900 rounded hover:bg-slate-800"
                >
                  <Download className="w-3 h-3" />
                  PDF
                </a>
              </div>
            )}
          </div>
          <div className="p-4">
            {preview ? (
              <pre className="p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap bg-slate-50 border border-slate-200 rounded-md max-h-[420px] overflow-y-auto text-slate-800">
                {preview.rendered_text}
              </pre>
            ) : (
              <div className="py-12 text-center text-sm text-slate-500">
                Generate a draft notice for a human-verified site to preview and download DOCX / PDF files.
              </div>
            )}
          </div>
        </section>
      </div>

      {/* History */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 text-sm font-semibold text-slate-900">
          Generated notices history ({notices.length})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs font-medium text-slate-500 border-b border-slate-200">
              <tr>
                <th className="text-left px-4 py-2.5">Notice ID</th>
                <th className="text-left px-4 py-2.5">Domain</th>
                <th className="text-left px-4 py-2.5">Verified category</th>
                <th className="text-left px-4 py-2.5">Verified by</th>
                <th className="text-left px-4 py-2.5">Generated UTC</th>
                <th className="text-right px-4 py-2.5">Downloads</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {notices.map((n) => (
                <tr key={n.notice_id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-mono text-xs text-slate-900">{n.notice_id}</td>
                  <td className="px-4 py-2.5 font-mono text-xs text-slate-700">{n.domain}</td>
                  <td className="px-4 py-2.5 text-xs capitalize text-slate-700">{n.category}</td>
                  <td className="px-4 py-2.5 text-xs text-slate-700">{n.verified_by}</td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500 tabular-nums">{formatUtc(n.generated_at)}</td>
                  <td className="px-4 py-2.5 text-right text-xs space-x-3 whitespace-nowrap">
                    <a
                      href={n.docx_path.startsWith('/api/') ? n.docx_path : `/api/notices/download/${n.docx_path}`}
                      className="text-blue-700 hover:underline font-medium"
                    >
                      DOCX
                    </a>
                    <a
                      href={n.pdf_path.startsWith('/api/') ? n.pdf_path : `/api/notices/download/${n.pdf_path}`}
                      className="text-blue-700 hover:underline font-medium"
                    >
                      PDF
                    </a>
                  </td>
                </tr>
              ))}
              {notices.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-sm text-slate-500">
                    No notices generated yet.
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
