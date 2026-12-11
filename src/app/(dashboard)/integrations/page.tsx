"use client";

import React, { useCallback, useState } from "react";
import { Plug, RefreshCw, ExternalLink } from "lucide-react";
import { useAuth } from "@/lib/auth/auth-provider";
import { ErrorNote, Loading, useAuthedGet } from "@/components/intel/panels";

type State = "CONNECTED" | "NOT_CONFIGURED" | "ACCESS_REQUEST_REQUIRED" | "UNAVAILABLE" | "ERROR" | "DEMO_DATA";

interface Provider {
  id: string;
  name: string;
  category: "news" | "land-records" | "courts" | "maps" | "property-market" | "platform";
  state: State;
  enabled: boolean;
  configured: boolean;
  lastSuccessAt: string | null;
  lastErrorAt: string | null;
  lastError: string | null;
  recordsRetrieved: number;
  docsUrl: string;
  signupUrl?: string;
  costNote: string;
  notes?: string;
}
interface Status {
  providers: Provider[];
  checkedAt: string;
}

const BADGE: Record<State, { label: string; cls: string }> = {
  CONNECTED: { label: "Connected", cls: "bg-emerald-500/12 text-emerald-400 border-emerald-500/30" },
  NOT_CONFIGURED: { label: "Not configured", cls: "bg-white/[0.05] text-platinum/60 border-white/15" },
  ACCESS_REQUEST_REQUIRED: { label: "Access request required", cls: "bg-amber-500/12 text-amber-300 border-amber-500/30" },
  UNAVAILABLE: { label: "Unavailable", cls: "bg-orange-500/12 text-orange-300 border-orange-500/30" },
  ERROR: { label: "Error", cls: "bg-rose-500/12 text-rose-300 border-rose-500/30" },
  DEMO_DATA: { label: "Demo data", cls: "bg-sky-500/12 text-sky-300 border-sky-500/30" },
};

const CATEGORIES: { id: Provider["category"]; title: string }[] = [
  { id: "news", title: "News" },
  { id: "courts", title: "Courts" },
  { id: "land-records", title: "Land records and documents" },
  { id: "maps", title: "Maps" },
  { id: "property-market", title: "Property market" },
  { id: "platform", title: "Document reading and AI" },
];

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : "Never");

function Row({ p }: { p: Provider }) {
  const b = BADGE[p.state];
  return (
    <li className="p-4 grid gap-3 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)] items-start border-t border-white/[0.06] first:border-t-0">
      <div className="min-w-0 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-bold text-platinum">{p.name}</h3>
          <span className={`pi-pill text-[10px] px-2.5 py-0.5 uppercase tracking-wide ${b.cls}`}>{b.label}</span>
        </div>
        {p.notes && <p className="text-xs text-platinum/55 leading-relaxed max-w-prose">{p.notes}</p>}
        {p.lastError && <p className="text-xs text-rose-300 break-words">Last error: {p.lastError}{p.lastErrorAt ? ` (${when(p.lastErrorAt)})` : ""}</p>}
        <p className="text-xs flex flex-wrap gap-x-4 gap-y-1">
          {p.docsUrl && (
            <a href={p.docsUrl} target="_blank" rel="noopener noreferrer" className="text-platinum/60 hover:text-platinum underline underline-offset-2 inline-flex items-center gap-1">
              Docs <ExternalLink className="w-3 h-3" />
            </a>
          )}
          {p.signupUrl && (
            <a href={p.signupUrl} target="_blank" rel="noopener noreferrer" className="text-platinum/60 hover:text-platinum underline underline-offset-2 inline-flex items-center gap-1">
              Sign up <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </p>
      </div>
      <dl className="text-xs space-y-1">
        <div><dt className="text-platinum/40 inline">Last success: </dt><dd className="text-platinum/80 inline">{when(p.lastSuccessAt)}</dd></div>
        <div><dt className="text-platinum/40 inline">Records retrieved: </dt><dd className="text-platinum/80 inline font-mono tabular-nums">{p.recordsRetrieved.toLocaleString()}</dd></div>
      </dl>
      <p className="text-xs text-platinum/60">{p.costNote}</p>
    </li>
  );
}

export default function IntegrationsPage() {
  const { getAccessToken } = useAuth();
  const { data, error, loading } = useAuthedGet<Status>("/api/integrations/status");
  const [live, setLive] = useState<Status | null>(null);
  const [running, setRunning] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);

  const runLive = useCallback(async () => {
    setRunning(true);
    setLiveError(null);
    try {
      const token = getAccessToken();
      const res = await fetch("/api/integrations/status?live=1", { headers: token ? { Authorization: `Bearer ${token}` } : {} });
      const json = await res.json();
      if (json.success) setLive(json.data);
      else setLiveError(json.error || "The live checks failed.");
    } catch (e: any) {
      setLiveError(e.message || "Network error.");
    } finally {
      setRunning(false);
    }
  }, [getAccessToken]);

  const status = live ?? data;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-sora text-2xl font-extrabold text-platinum tracking-tight flex items-center gap-2.5">
            <span className="pi-icon-tile w-9 h-9 text-platinum/80"><Plug className="w-5 h-5" /></span>
            Live API Integration Status
          </h1>
          <p className="text-xs text-platinum/45 mt-1 max-w-prose">
            Which outside data sources PropIntel can reach. A source shows as connected only after a real call has succeeded. Sample data is labelled as such.
          </p>
        </div>
        <div className="text-right space-y-1">
          <button
            onClick={runLive}
            disabled={running}
            className="pi-pill border-white/20 bg-white/[0.06] hover:bg-white/[0.1] text-platinum text-xs px-4 py-2 disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white/60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${running ? "animate-spin" : ""}`} /> {running ? "Running checks…" : "Run live checks"}
          </button>
          {status && <p className="text-[11px] text-platinum/40">Checked {when(status.checkedAt)}{live ? " (live)" : ""}</p>}
        </div>
      </div>

      {liveError && <ErrorNote text={liveError} />}

      {loading ? (
        <Loading text="Loading integration status…" />
      ) : error ? (
        <ErrorNote text={error} />
      ) : !status?.providers.length ? (
        <div className="pi-card p-8 text-center text-xs text-platinum/50">No integrations are registered.</div>
      ) : (
        CATEGORIES.map((c) => {
          const list = status.providers.filter((p) => p.category === c.id);
          if (!list.length) return null;
          return (
            <section key={c.id} className="space-y-3">
              <h2 className="font-sora text-sm font-bold text-platinum/80">{c.title}</h2>
              <ul className="pi-card overflow-hidden">{list.map((p) => <Row key={p.id} p={p} />)}</ul>
            </section>
          );
        })
      )}
    </div>
  );
}
