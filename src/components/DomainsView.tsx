import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type { DomainIntelRecord } from '../core/types';
import { api, formatUtc } from '../lib/api';

interface DomainsViewProps {
  domains: DomainIntelRecord[];
  onRefresh: () => void;
}

export function DomainsView({ domains, onRefresh }: DomainsViewProps) {
  const [selectedDomain, setSelectedDomain] = useState<string>(domains[0]?.domain || '');
  const [busy, setBusy] = useState(false);

  const selected = domains.find((d) => d.domain === selectedDomain) || domains[0] || null;

  const handleRefresh = async (dom: string) => {
    setBusy(true);
    try {
      await api.refreshDomain(dom);
      onRefresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Domain intelligence
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Cached WHOIS, DNS, hosting ASN, IP, and SSL certificate lookups stored locally in SQLite for offline repeat access.
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-6 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs font-medium text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="text-left px-4 py-2.5">Domain</th>
                  <th className="text-left px-4 py-2.5">Resolved IP</th>
                  <th className="text-left px-4 py-2.5">ASN</th>
                  <th className="text-left px-4 py-2.5">Blacklist</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {domains.map((d) => (
                  <tr
                    key={d.domain}
                    onClick={() => setSelectedDomain(d.domain)}
                    className={`cursor-pointer ${selected?.domain === d.domain ? 'bg-blue-50/70' : 'hover:bg-slate-50'}`}
                  >
                    <td className="px-4 py-3 font-mono text-xs text-slate-900">{d.domain}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700">{d.resolved_ip}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{d.asn}</td>
                    <td className="px-4 py-3 text-xs">
                      {d.blacklist_hit ? (
                        <span className="text-red-700 font-medium">Listed</span>
                      ) : (
                        <span className="text-slate-500">Clear</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <section className="xl:col-span-6 bg-white border border-slate-200 rounded-lg">
          {selected ? (
            <div>
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold font-mono text-slate-900 truncate">{selected.domain}</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Source: {selected.lookup_source} · Cached {formatUtc(selected.cached_at)}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleRefresh(selected.domain)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
                  Re-check cache
                </button>
              </div>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 p-5 text-xs">
                {[
                  ['Registrar', selected.registrar],
                  ['Domain status', selected.domain_status],
                  ['Creation date', selected.creation_date],
                  ['Expiry date', selected.expiry_date],
                  ['Abuse contact', selected.abuse_contact],
                  ['Resolved IP', selected.resolved_ip],
                  ['Hosting organization', selected.hosting_org],
                  ['ASN', selected.asn],
                  ['SSL issuer', selected.ssl_issuer],
                  ['SSL validity', selected.ssl_validity],
                  ['Nameservers', selected.nameservers],
                  ['MX records', selected.mx_records],
                ].map(([label, value]) => (
                  <div key={label} className={label === 'Nameservers' || label === 'MX records' ? 'sm:col-span-2' : ''}>
                    <dt className="text-slate-500">{label}</dt>
                    <dd className="font-mono text-slate-900 mt-0.5 break-all">{value || 'unavailable'}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ) : (
            <div className="p-8 text-center text-sm text-slate-500">Select a domain to inspect cached intelligence.</div>
          )}
        </section>
      </div>
    </div>
  );
}
