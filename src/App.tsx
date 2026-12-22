/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  CheckSquare,
  Database,
  Download,
  FileText,
  FlaskConical,
  Globe,
  LayoutDashboard,
  Menu,
  SearchCode,
  Settings,
  ShieldAlert,
  Sliders,
  X,
} from 'lucide-react';
import type {
  ComplaintRecord,
  DomainIntelRecord,
  EvalSummary,
  EvidenceRecord,
  ExtractedIndicator,
  MonitoringAlert,
  NoticeRecord,
  QuarantineRecord,
  ScoringRulesConfig,
} from './core/types';
import { api } from './lib/api';
import { OverviewView } from './components/OverviewView';
import { IngestionView } from './components/IngestionView';
import { IndicatorsView } from './components/IndicatorsView';
import { EvidenceView } from './components/EvidenceView';
import { DomainsView } from './components/DomainsView';
import { ScoringView } from './components/ScoringView';
import { VerificationView } from './components/VerificationView';
import { NoticesView } from './components/NoticesView';
import { MonitoringView } from './components/MonitoringView';
import { EvaluationView } from './components/EvaluationView';
import { SettingsView } from './components/SettingsView';

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'ingestion', label: 'Ingestion', icon: Database },
  { id: 'indicators', label: 'Indicators', icon: SearchCode },
  { id: 'evidence', label: 'Evidence ledger', icon: ShieldAlert },
  { id: 'domains', label: 'Domain intel', icon: Globe },
  { id: 'scoring', label: 'Scoring rules', icon: Sliders },
  { id: 'verification', label: 'Verification', icon: CheckSquare },
  { id: 'notices', label: 'Sec 79(3)(b) notices', icon: FileText },
  { id: 'monitoring', label: 'Monitoring', icon: Activity },
  { id: 'evaluation', label: '50-row tests', icon: FlaskConical },
  { id: 'settings', label: 'Settings', icon: Settings },
] as const;

export default function App() {
  const [activeTab, setActiveTab] = useState<string>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [overview, setOverview] = useState<{
    counts: Record<string, number>;
    indicators_by_type: Array<{ type: string; cnt: number }>;
    risk_distribution: Record<string, number>;
    top_risk_sites: EvidenceRecord[];
  } | null>(null);
  const [complaints, setComplaints] = useState<ComplaintRecord[]>([]);
  const [quarantine, setQuarantine] = useState<QuarantineRecord[]>([]);
  const [indicators, setIndicators] = useState<ExtractedIndicator[]>([]);
  const [indicatorCounts, setIndicatorCounts] = useState<Array<{ type: string; cnt: number }>>([]);
  const [indFilterType, setIndFilterType] = useState('');
  const [indSearch, setIndSearch] = useState('');
  const [evidence, setEvidence] = useState<EvidenceRecord[]>([]);
  const [domains, setDomains] = useState<DomainIntelRecord[]>([]);
  const [rulesConfig, setRulesConfig] = useState<ScoringRulesConfig | null>(null);
  const [notices, setNotices] = useState<NoticeRecord[]>([]);
  const [noticeTemplate, setNoticeTemplate] = useState('');
  const [alerts, setAlerts] = useState<MonitoringAlert[]>([]);
  const [monSchedule, setMonSchedule] = useState({ enabled: true, interval_minutes: 60 });
  const [evalSummary, setEvalSummary] = useState<EvalSummary | null>(null);
  const [appConfig, setAppConfig] = useState<Record<string, any>>({});

  const refreshAll = useCallback(async () => {
    try {
      const [ov, cmp, ind, ev, dom, rules, ntc, mon, evl, cfg] = await Promise.all([
        api.overview(),
        api.complaints(),
        api.indicators(indFilterType, indSearch),
        api.evidence(),
        api.domains(),
        api.getScoringRules(),
        api.notices(),
        api.monitoring(),
        api.evalSummary(),
        api.config(),
      ]);
      setOverview(ov);
      setComplaints(cmp.complaints);
      setQuarantine(cmp.quarantine);
      setIndicators(ind.indicators);
      setIndicatorCounts(ind.counts);
      setEvidence(ev.evidence);
      setDomains(dom.domains);
      setRulesConfig(rules);
      setNotices(ntc.notices);
      setNoticeTemplate(ntc.template);
      setAlerts(mon.alerts);
      setMonSchedule(mon.schedule);
      setEvalSummary(evl);
      setAppConfig(cfg);
      setLoadError('');
    } catch (err: any) {
      setLoadError(err?.message || 'Unable to load workspace data.');
    } finally {
      setLoading(false);
    }
  }, [indFilterType, indSearch]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const handleIndicatorFilter = async (type: string, q: string) => {
    setIndFilterType(type);
    setIndSearch(q);
    try {
      const data = await api.indicators(type, q);
      setIndicators(data.indicators);
      setIndicatorCounts(data.counts);
    } catch {
      // keep previous rows on transient error
    }
  };

  const activeLabel = NAV_ITEMS.find((n) => n.id === activeTab)?.label || 'Overview';

  const navigate = (tab: string) => {
    setActiveTab(tab);
    setMobileNavOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-[#F5F7FA] text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen">
        <div className="px-5 h-14 flex items-center border-b border-slate-200">
          <span className="text-sm font-semibold tracking-tight text-slate-900 whitespace-nowrap">
            NCRP Cyber Patrol
          </span>
        </div>
        <nav aria-label="Primary modules" className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-[13px] rounded-md transition-colors whitespace-nowrap shrink-0 text-left ${
                  active
                    ? 'bg-slate-900 text-white font-medium'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
        <div className="px-4 py-3 border-t border-slate-200 text-xs text-slate-500">
          Offline SQLite storage
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/40" onClick={() => setMobileNavOpen(false)} />
          <aside className="relative w-64 max-w-[82vw] bg-white h-full border-r border-slate-200 flex flex-col z-10">
            <div className="px-4 h-14 flex items-center justify-between border-b border-slate-200">
              <span className="text-sm font-semibold text-slate-900">NCRP Cyber Patrol</span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 text-slate-600 hover:text-slate-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav aria-label="Mobile modules" className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-sm rounded-md whitespace-nowrap ${
                      active ? 'bg-slate-900 text-white font-medium' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-14 bg-white border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-1.5 text-slate-700 hover:bg-slate-100 rounded-md"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-slate-500 truncate whitespace-nowrap">
              <span>Workbench</span>
              <span className="mx-2 text-slate-300">/</span>
              <span className="font-medium text-slate-900">{activeLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href="/api/export/csv"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </a>
            <a
              href="/api/export/xlsx"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Export XLSX
            </a>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {loading ? (
            <div className="bg-white border border-slate-200 rounded-lg p-8 text-sm text-slate-500">
              Loading SQLite workspace...
            </div>
          ) : loadError ? (
            <div className="bg-red-50 border border-red-200 rounded-lg p-6 text-sm text-red-800" role="alert">
              {loadError}
            </div>
          ) : (
            <>
              {activeTab === 'overview' && overview && (
                <OverviewView
                  counts={overview.counts}
                  indicatorsByType={overview.indicators_by_type}
                  riskDistribution={overview.risk_distribution}
                  topRiskSites={overview.top_risk_sites}
                  onNavigate={navigate}
                />
              )}
              {activeTab === 'ingestion' && (
                <IngestionView complaints={complaints} quarantine={quarantine} onChanged={refreshAll} />
              )}
              {activeTab === 'indicators' && (
                <IndicatorsView
                  indicators={indicators}
                  counts={indicatorCounts}
                  filterType={indFilterType}
                  searchQuery={indSearch}
                  onFilterChange={handleIndicatorFilter}
                  onExtracted={refreshAll}
                />
              )}
              {activeTab === 'evidence' && <EvidenceView evidence={evidence} onAdded={refreshAll} />}
              {activeTab === 'domains' && <DomainsView domains={domains} onRefresh={refreshAll} />}
              {activeTab === 'scoring' && rulesConfig && (
                <ScoringView
                  evidence={evidence}
                  domains={domains}
                  rulesConfig={rulesConfig}
                  onSaved={(next, updated) => {
                    setRulesConfig(next);
                    setEvidence(updated);
                    refreshAll();
                  }}
                />
              )}
              {activeTab === 'verification' && (
                <VerificationView evidence={evidence} onVerified={refreshAll} />
              )}
              {activeTab === 'notices' && (
                <NoticesView
                  evidence={evidence}
                  notices={notices}
                  initialTemplate={noticeTemplate}
                  onGenerated={refreshAll}
                />
              )}
              {activeTab === 'monitoring' && (
                <MonitoringView alerts={alerts} schedule={monSchedule} onUpdated={refreshAll} />
              )}
              {activeTab === 'evaluation' && <EvaluationView initialSummary={evalSummary} />}
              {activeTab === 'settings' && (
                <SettingsView initialConfig={appConfig} onSaved={(cfg) => setAppConfig(cfg)} />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
