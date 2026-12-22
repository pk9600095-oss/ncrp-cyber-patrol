import { useState, type FormEvent } from 'react';
import { Save } from 'lucide-react';
import { api } from '../lib/api';

interface SettingsViewProps {
  initialConfig: Record<string, any>;
  onSaved: (cfg: Record<string, any>) => void;
}

export function SettingsView({ initialConfig, onSaved }: SettingsViewProps) {
  const [offlineMode, setOfflineMode] = useState<boolean>(Boolean(initialConfig?.app?.offline_mode ?? true));
  const [allowLive, setAllowLive] = useState<boolean>(Boolean(initialConfig?.app?.allow_live_network_lookups ?? false));
  const [ollamaUrl, setOllamaUrl] = useState<string>(initialConfig?.ollama?.base_url || 'http://127.0.0.1:11434');
  const [ollamaModel, setOllamaModel] = useState<string>(initialConfig?.ollama?.model || 'llama3.1');
  const [agency, setAgency] = useState<string>(initialConfig?.notices?.issuing_agency || 'Cyber Crime Investigation Cell (State Police)');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    try {
      const next = {
        ...initialConfig,
        app: {
          ...(initialConfig?.app || {}),
          offline_mode: offlineMode,
          allow_live_network_lookups: allowLive,
        },
        ollama: {
          ...(initialConfig?.ollama || {}),
          enabled: true,
          base_url: ollamaUrl,
          model: ollamaModel,
        },
        notices: {
          ...(initialConfig?.notices || {}),
          issuing_agency: agency,
        },
      };
      await api.saveConfig(next);
      onSaved(next);
      setMsg('Saved settings to config.yaml.');
    } catch (err: any) {
      setMsg(err?.message || 'Failed to save settings.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Offline configuration &amp; local runbook
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Settings persist directly in <span className="font-mono text-slate-800">config.yaml</span>. No API keys are hardcoded.
        </p>
      </div>

      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
        <div className="space-y-3">
          <label className="flex items-start gap-3 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={offlineMode}
              onChange={(e) => setOfflineMode(e.target.checked)}
              className="mt-1 rounded border-slate-300"
            />
            <span>
              <span className="font-medium text-slate-900 block">Strict offline mode</span>
              <span className="text-xs text-slate-500">Runs ingestion, regex extraction, caching, scoring, verification, and notices with zero internet access.</span>
            </span>
          </label>
          <label className="flex items-start gap-3 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={allowLive}
              onChange={(e) => setAllowLive(e.target.checked)}
              className="mt-1 rounded border-slate-300"
            />
            <span>
              <span className="font-medium text-slate-900 block">Allow live network lookups</span>
              <span className="text-xs text-slate-500">Explicitly opt in before fetching external URLs or WHOIS/DNS records. Private and loopback IPs remain blocked.</span>
            </span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
          <div>
            <label htmlFor="cfg-ollama-url" className="block text-xs font-medium text-slate-700 mb-1">
              Ollama base URL
            </label>
            <input
              id="cfg-ollama-url"
              type="text"
              value={ollamaUrl}
              onChange={(e) => setOllamaUrl(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label htmlFor="cfg-ollama-model" className="block text-xs font-medium text-slate-700 mb-1">
              Ollama model name
            </label>
            <input
              id="cfg-ollama-model"
              type="text"
              value={ollamaModel}
              onChange={(e) => setOllamaModel(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
            />
          </div>
        </div>

        <div>
          <label htmlFor="cfg-agency" className="block text-xs font-medium text-slate-700 mb-1">
            Default notice issuing agency
          </label>
          <input
            id="cfg-agency"
            type="text"
            value={agency}
            onChange={(e) => setAgency(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
          />
        </div>

        {msg && <div className="text-xs text-emerald-700">{msg}</div>}

        <button
          type="submit"
          disabled={busy}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800"
        >
          <Save className="w-4 h-4" />
          {busy ? 'Saving...' : 'Save config.yaml'}
        </button>
      </form>

      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">Standalone Python / FastAPI offline commands</h2>
        <pre className="p-3.5 bg-slate-900 text-slate-100 rounded-md font-mono text-xs overflow-x-auto leading-relaxed">
{`python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
playwright install chromium
python3 -m app.sample_data
python3 tests/test_extraction.py
uvicorn main:app --reload --host 127.0.0.1 --port 8000`}
        </pre>
      </section>
    </div>
  );
}
