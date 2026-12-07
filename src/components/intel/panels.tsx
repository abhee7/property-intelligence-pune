"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/lib/auth/auth-provider";
import { CHART_SERIES } from "@/lib/chart-theme";
import { AlertTriangle, CheckCircle2, FlaskConical, Loader2, RefreshCw, ShieldCheck } from "lucide-react";

// ─── Fetch helper: every call is authenticated and unwraps { success, data, error } ───

export function useAuthedGet<T>(url: string) {
  const { getAccessToken } = useAuth();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const token = getAccessToken();
      const res = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
      const json = await res.json();
      if (json.success) {
        setData(json.data);
        setError(null);
      } else {
        setError(json.error || "Couldn't load this section.");
      }
    } catch (err: any) {
      setError(err.message || "Network error.");
    } finally {
      setLoading(false);
    }
  }, [url, getAccessToken]);

  useEffect(() => {
    load();
  }, [load]);

  return { data, error, loading, reload: load };
}

export function Loading({ text }: { text: string }) {
  return (
    <div className="pi-surface p-6 text-xs text-platinum/50 flex items-center justify-center gap-2">
      <Loader2 className="w-4 h-4 animate-spin" /> {text}
    </div>
  );
}

export function ErrorNote({ text }: { text: string }) {
  return (
    <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300 flex gap-2">
      <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-px" /> {text}
    </div>
  );
}

const humanize = (s: string) => s.replace(/_/g, " ");
const dash = "—";

// ─── Model predictions ───

export interface Prediction {
  modelKind: "price_tier" | "rule_surrogate";
  modelName: string;
  label: string;
  probabilities: Record<string, number>;
  explanation: { feature: string; value: string | number | null; shap: number }[];
  features?: { basis?: string } & Record<string, unknown>;
  note?: string | null;
}

const BASIS_TEXT: Record<string, string> = {
  out_of_fold: "This property was in the training data, but this prediction comes from a model that never saw it, so it is a fair test.",
  held_out: "This property was kept out of training and used to check the model, so the model has not seen it.",
  new_property: "This property is new to the model. It was never in the training data.",
};

const KIND_TEXT = {
  price_tier: { title: "Price tier", sub: "Trained on real Kaggle asking prices" },
  rule_surrogate: { title: "Rule surrogate", sub: "Demonstration only" },
} as const;

function PredictionCard({ p }: { p: Prediction }) {
  const demo = p.modelKind === "rule_surrogate";
  const probs = Object.entries(p.probabilities ?? {}).sort((a, b) => b[1] - a[1]);
  const maxShap = Math.max(...p.explanation.map((e) => Math.abs(e.shap)), 1e-9);
  const basis = p.features?.basis ? BASIS_TEXT[p.features.basis] : null;

  return (
    <div className="pi-surface p-4 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h4 className="font-sora text-sm font-bold text-platinum">{KIND_TEXT[p.modelKind]?.title ?? p.modelKind}</h4>
          <p className="text-[11px] text-platinum/45">
            {KIND_TEXT[p.modelKind]?.sub} · {p.modelName === "xgboost" ? "XGBoost" : humanize(p.modelName)}
          </p>
        </div>
        <div className="text-right">
          <span className="text-[10px] text-platinum/40 font-semibold block">Predicted</span>
          <span className="font-sora text-xl font-extrabold text-platinum capitalize">{p.label.toLowerCase()}</span>
        </div>
      </div>

      {demo && (
        <p className="rounded-lg border border-amber-500/25 bg-amber-500/10 text-amber-300 text-xs p-2.5 flex gap-2">
          <FlaskConical className="w-4 h-4 flex-shrink-0 mt-px" />
          Demonstration. This model copies PropIntel&apos;s own rule engine. It does not predict real-world risk.
        </p>
      )}

      <div className="space-y-1.5">
        <p className="text-[10px] font-bold uppercase tracking-wider text-platinum/40">Probability by class</p>
        {probs.map(([cls, v]) => (
          <div key={cls} className="grid grid-cols-[84px_1fr_44px] items-center gap-2 text-xs">
            <span className={`capitalize truncate ${cls === p.label ? "font-bold text-platinum" : "text-platinum/55"}`}>{cls.toLowerCase()}</span>
            <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden">
              <div
                className="h-full rounded-full"
                style={{ width: `${Math.max(v * 100, 0.5)}%`, background: cls === p.label ? CHART_SERIES[0] : "rgba(244,246,250,0.28)" }}
              />
            </div>
            <span className="font-mono text-platinum/70 text-right tabular-nums">{(v * 100).toFixed(1)}%</span>
          </div>
        ))}
      </div>

      {p.explanation.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-platinum/40">
            What pushed the prediction{" "}
            <span className="normal-case font-medium">
              (<span style={{ color: CHART_SERIES[0] }}>toward</span> / <span style={{ color: CHART_SERIES[1] }}>away from</span> &ldquo;{p.label.toLowerCase()}&rdquo;)
            </span>
          </p>
          {p.explanation.map((e) => {
            const pct = (Math.abs(e.shap) / maxShap) * 50;
            const pos = e.shap >= 0;
            return (
              <div key={e.feature} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)_48px] items-center gap-2 text-xs">
                <span className="truncate text-platinum/75" title={`${humanize(e.feature)}: ${e.value ?? dash}`}>
                  <span className="capitalize">{humanize(e.feature)}</span>
                  <span className="text-platinum/40"> · {e.value ?? dash}</span>
                </span>
                <div className="relative h-2 rounded-full bg-white/[0.05]">
                  <div className="absolute inset-y-0 left-1/2 w-px bg-white/20" />
                  <div
                    className="absolute inset-y-0 rounded-full"
                    style={{ width: `${pct}%`, [pos ? "left" : "right"]: "50%", background: pos ? CHART_SERIES[0] : CHART_SERIES[1] }}
                  />
                </div>
                <span className="font-mono text-right text-platinum/70 tabular-nums">
                  {pos ? "+" : "−"}
                  {Math.abs(e.shap).toFixed(2)}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {p.note && <p className="text-xs text-platinum/70 leading-relaxed">{p.note}</p>}
      {basis && <p className="text-[11px] text-platinum/45 leading-relaxed">{basis}</p>}
    </div>
  );
}

export function PredictionCards({ predictions }: { predictions: Prediction[] }) {
  const ordered = [...predictions].sort((a) => (a.modelKind === "price_tier" ? -1 : 1));
  const hasTier = ordered.some((p) => p.modelKind === "price_tier");
  return (
    <div className="space-y-4">
      {!hasTier && (
        <p className="pi-surface p-3 text-xs text-platinum/50">
          No price-tier prediction for this property. That model only covers flats and houses with listing details, so plots only get the rule surrogate.
        </p>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        {ordered.map((p) => (
          <PredictionCard key={p.modelKind} p={p} />
        ))}
      </div>
    </div>
  );
}

export function PredictionPanel({ propertyId }: { propertyId: string }) {
  const { getAccessToken } = useAuth();
  const url = `/api/properties/${propertyId}/prediction`;
  const { data, error, loading, reload } = useAuthedGet<{ predictions: Prediction[] }>(url);
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);

  async function rerun() {
    setRunning(true);
    setRunError(null);
    try {
      const token = getAccessToken();
      const res = await fetch(url, { method: "POST", headers: token ? { Authorization: `Bearer ${token}` } : {} });
      const json = await res.json();
      if (!json.success) setRunError(json.error || "The models could not be run.");
      else await reload();
    } catch (err: any) {
      setRunError(err.message || "Network error.");
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-platinum/50 max-w-xl">
          Each model reads this property&apos;s details and predicts a class. The bars show how sure it is, and the factors show what moved the result.
        </p>
        <button onClick={rerun} disabled={running} className="pi-btn-ghost inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold text-platinum/80 disabled:opacity-60">
          <RefreshCw className={`w-3.5 h-3.5 ${running ? "animate-spin" : ""}`} />
          {running ? "Running the models…" : "Re-run models"}
        </button>
      </div>
      {running && <p className="text-xs text-platinum/50">This takes about 8 seconds.</p>}
      {runError && <ErrorNote text={runError} />}
      {loading ? (
        <Loading text="Loading predictions…" />
      ) : error ? (
        <ErrorNote text={error} />
      ) : !data?.predictions.length ? (
        <p className="pi-surface p-6 text-center text-xs text-platinum/50">No predictions yet. Press Re-run models to create them.</p>
      ) : (
        <PredictionCards predictions={data.predictions} />
      )}
    </div>
  );
}

// ─── Ownership timeline ───

export interface OwnershipEvent {
  date: string | null;
  kind: "record_owner" | "sale_deed" | "seven_twelve" | "ownership_conflict";
  names?: string[];
  from?: string;
  to?: string;
  source: string;
  sourceId?: string;
  verified: boolean;
}

const EVENT_LABEL: Record<OwnershipEvent["kind"], string> = {
  record_owner: "Owner on record",
  sale_deed: "Sale deed",
  seven_twelve: "7/12 extract",
  ownership_conflict: "Ownership conflict",
};

export function OwnershipList({ events }: { events: OwnershipEvent[] }) {
  if (!events.length) return <p className="pi-surface p-6 text-center text-xs text-platinum/50">No ownership information on file yet.</p>;
  const sorted = [...events].sort((a, b) => (a.date && b.date ? a.date.localeCompare(b.date) : a.date ? -1 : b.date ? 1 : 0));
  return (
    <ol className="space-y-0">
      {sorted.map((e, i) => {
        const who = e.names?.join(", ") || [e.from, e.to].filter(Boolean).join(" → ") || dash;
        const conflict = e.kind === "ownership_conflict";
        return (
          <li key={i} className="grid grid-cols-[18px_1fr] gap-3">
            <div className="flex flex-col items-center">
              <span className={`mt-1.5 w-2.5 h-2.5 rounded-full ${conflict ? "bg-rose-400" : e.verified ? "bg-emerald-400" : "bg-platinum/40"}`} />
              {i < sorted.length - 1 && <span className="flex-1 w-px bg-white/10" />}
            </div>
            <div className="pb-4 text-xs space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-platinum">{EVENT_LABEL[e.kind] ?? e.kind}</span>
                <span className="text-platinum/45">{e.date ? new Date(e.date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "Date not known"}</span>
                <span className={`pi-pill border-transparent text-[10px] px-2 py-0.5 ${e.verified ? "bg-emerald-500/12 text-emerald-400" : "bg-white/[0.06] text-platinum/55"}`}>
                  {e.verified ? "Verified" : "Not verified"}
                </span>
              </div>
              <p className="text-platinum/80">{who}</p>
              <p className="text-platinum/40 truncate" title={e.source}>Source: {e.source}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function OwnershipTimeline({ propertyId }: { propertyId: string }) {
  const { data, error, loading } = useAuthedGet<{ events: OwnershipEvent[] }>(`/api/properties/${propertyId}/ownership`);
  if (loading) return <Loading text="Loading ownership…" />;
  if (error) return <ErrorNote text={error} />;
  return <OwnershipList events={data?.events ?? []} />;
}

// ─── Document consistency ───

export interface ConsistencyField {
  field: string;
  agree: boolean;
  values: { documentId: string; documentName: string; value: string | number | null; corrected: boolean }[];
}

const CONSISTENCY_LABEL: Record<string, string> = {
  surveyNumber: "Survey number",
  ownerName: "Owner name",
  village: "Village",
  areaSqft: "Area (sq ft)",
};

export function ConsistencyList({ fields, missing }: { fields: ConsistencyField[]; missing: string[] }) {
  return (
    <div className="space-y-3">
      {fields.length === 0 ? (
        <p className="pi-surface p-6 text-center text-xs text-platinum/50">No documents have been read yet, so there is nothing to compare.</p>
      ) : (
        fields.map((f) => (
          <div key={f.field} className="pi-surface p-3 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-platinum">{CONSISTENCY_LABEL[f.field] ?? f.field}</span>
              {f.values.length < 2 ? (
                <span className="pi-pill border-transparent bg-white/[0.06] text-platinum/55 text-[10px] px-2 py-0.5">Only one document</span>
              ) : f.agree ? (
                <span className="pi-pill border-transparent bg-emerald-500/12 text-emerald-400 text-[10px] px-2 py-0.5 gap-1">
                  <CheckCircle2 className="w-3 h-3" /> Documents agree
                </span>
              ) : (
                <span className="pi-pill border-transparent bg-rose-500/12 text-rose-400 text-[10px] px-2 py-0.5 gap-1">
                  <AlertTriangle className="w-3 h-3" /> Documents disagree
                </span>
              )}
            </div>
            <div className="divide-y divide-white/[0.06]">
              {f.values.map((v) => (
                <div key={v.documentId} className="py-1.5 grid sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-x-4 gap-y-0.5">
                  <span className="text-platinum/45 truncate" title={v.documentName}>{v.documentName}</span>
                  <span className="text-platinum font-semibold">
                    {v.value ?? dash}
                    {v.corrected && (
                      <span className="ml-2 pi-pill border-transparent bg-sky-500/12 text-sky-400 text-[10px] px-2 py-0.5 gap-1 align-middle">
                        <ShieldCheck className="w-3 h-3" /> Corrected by reviewer
                      </span>
                    )}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ))
      )}
      {missing.length > 0 && (
        <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-xs text-amber-300 flex gap-2">
          <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-px" />
          <span>Mandatory documents not uploaded: <b>{missing.join(", ")}</b>.</span>
        </div>
      )}
    </div>
  );
}

export function ConsistencyPanel({ propertyId }: { propertyId: string }) {
  const { data, error, loading } = useAuthedGet<{ fields: ConsistencyField[]; missing: string[] }>(`/api/properties/${propertyId}/document-consistency`);
  if (loading) return <Loading text="Comparing documents…" />;
  if (error) return <ErrorNote text={error} />;
  return <ConsistencyList fields={data?.fields ?? []} missing={data?.missing ?? []} />;
}
