"use client";

import React from "react";
import { BrainCircuit, FlaskConical, Database } from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from "recharts";
import {
  CHART_SERIES,
  CHART_INK,
  CHART_TOOLTIP_STYLE,
  CHART_TOOLTIP_LABEL_STYLE,
  CHART_TOOLTIP_ITEM_STYLE,
} from "@/lib/chart-theme";
import { ErrorNote, Loading, useAuthedGet } from "@/components/intel/panels";

interface ClassRow {
  precision: number;
  recall: number;
  f1: number;
  support: number;
}
interface Metrics {
  perClass?: Record<string, ClassRow>;
  accuracy: number;
  f1Macro: number;
  rocAucOvr: number;
}
interface ModelResult {
  name: string;
  validation: Metrics;
  test: Metrics;
  confusionMatrix: { labels: string[]; matrix: number[][] };
}
interface KindMetrics {
  kind: string;
  description: string;
  labelSource: "real" | "rule_engine";
  classes: string[];
  split: { train: number; validation: number; test: number; method: string };
  features: string[];
  models: ModelResult[];
  selected: string;
  selectionReason: string;
  globalShap: { feature: string; meanAbsShap: number }[];
  imbalanceHandling?: string;
  trainedAt: string;
  version: string;
  caveats: string[];
}

interface Eda {
  rows: { raw: number; duplicatesRemoved: number; noUsableRateDropped: number; afterRateFilter: number };
  ratePerSqft: { mean: number; quantiles: Record<string, number> };
  topLocalities: { value: string; count: number }[];
  localityCount: number;
  correlationWithRate: Record<string, number | null>;
}

const tooltipProps = {
  contentStyle: CHART_TOOLTIP_STYLE,
  labelStyle: CHART_TOOLTIP_LABEL_STYLE,
  itemStyle: CHART_TOOLTIP_ITEM_STYLE,
  cursor: { fill: "rgba(255,255,255,0.04)" },
};

const humanize = (s: string) => s.replace(/_/g, " ");
const modelName = (s: string) => (s === "xgboost" ? "XGBoost" : humanize(s));
const f3 = (n: number) => n.toFixed(3);
const MODEL_ORDER = ["logistic_regression", "random_forest", "xgboost"];

function ComparisonChart({ m, split }: { m: KindMetrics; split: "validation" | "test" }) {
  const rows = [
    { metric: "Macro-F1", key: "f1Macro" },
    { metric: "Accuracy", key: "accuracy" },
    { metric: "ROC-AUC", key: "rocAucOvr" },
  ].map((r) => ({
    metric: r.metric,
    ...Object.fromEntries(m.models.map((x) => [x.name, (x[split] as any)[r.key]])),
  }));
  return (
    <div>
      <h4 className="text-xs font-bold text-platinum/70 mb-2 capitalize">{split} split</h4>
      <div className="h-60" role="img" aria-label={`Bar chart comparing the models on the ${split} split`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
            <CartesianGrid stroke={CHART_INK.grid} vertical={false} />
            <XAxis dataKey="metric" tick={{ fill: CHART_INK.secondary, fontSize: 11 }} axisLine={{ stroke: CHART_INK.axis }} tickLine={false} />
            <YAxis domain={[0, 1]} tick={{ fill: CHART_INK.muted, fontSize: 11 }} axisLine={false} tickLine={false} />
            <Tooltip {...tooltipProps} formatter={(v: number) => f3(v)} />
            <Legend formatter={(v: string) => <span className="text-xs text-platinum/70">{modelName(v)}</span>} iconType="square" />
            {m.models.map((x, i) => (
              <Bar key={x.name} dataKey={x.name} name={x.name} fill={CHART_SERIES[MODEL_ORDER.indexOf(x.name) >= 0 ? MODEL_ORDER.indexOf(x.name) : i]} radius={[3, 3, 0, 0]} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function MetricsTable({ m }: { m: KindMetrics }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs text-left">
        <thead>
          <tr className="text-platinum/40">
            <th className="py-2 pr-3 font-bold" rowSpan={2}>Model</th>
            <th className="py-1 px-2 font-bold text-center" colSpan={3}>Validation</th>
            <th className="py-1 px-2 font-bold text-center" colSpan={3}>Test</th>
          </tr>
          <tr className="text-platinum/40">
            {["F1", "Acc", "AUC", "F1", "Acc", "AUC"].map((h, i) => (
              <th key={i} className="py-1 px-2 font-semibold text-right">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {m.models.map((x) => (
            <tr key={x.name} className="border-t border-white/[0.06]">
              <td className="py-2 pr-3 font-semibold text-platinum capitalize">
                {modelName(x.name)}
                {x.name === m.selected && <span className="ml-2 pi-pill border-transparent bg-emerald-500/12 text-emerald-400 text-[10px] px-2 py-0.5 normal-case">Selected</span>}
              </td>
              {[x.validation, x.test].flatMap((s, j) => [s.f1Macro, s.accuracy, s.rocAucOvr].map((v, k) => (
                <td key={`${j}${k}`} className="py-2 px-2 text-right font-mono tabular-nums text-platinum/75">{f3(v)}</td>
              )))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-[11px] text-platinum/40 mt-2">F1 is macro-F1. Acc is accuracy. AUC is one-vs-rest ROC-AUC.</p>
    </div>
  );
}

function PerClassTable({ model }: { model: ModelResult }) {
  return (
    <div className="space-y-4">
      {(["validation", "test"] as const).map((sp) => {
        const pc = model[sp].perClass;
        if (!pc) return null;
        return (
          <div key={sp} className="overflow-x-auto">
            <h4 className="text-xs font-bold text-platinum/70 mb-1 capitalize">{sp} split</h4>
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="text-platinum/40">
                  <th className="py-1 pr-3 font-bold">Class</th>
                  {["Precision", "Recall", "F1", "Support"].map((h) => <th key={h} className="py-1 px-2 font-semibold text-right">{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {Object.entries(pc).map(([c, r]) => (
                  <tr key={c} className={`border-t border-white/[0.06] ${c.endsWith("avg") ? "text-platinum/50" : "text-platinum/80"}`}>
                    <td className="py-1.5 pr-3 font-semibold capitalize">{c.toLowerCase()}</td>
                    <td className="py-1.5 px-2 text-right font-mono tabular-nums">{f3(r.precision)}</td>
                    <td className="py-1.5 px-2 text-right font-mono tabular-nums">{f3(r.recall)}</td>
                    <td className="py-1.5 px-2 text-right font-mono tabular-nums">{f3(r.f1)}</td>
                    <td className="py-1.5 px-2 text-right font-mono tabular-nums">{r.support}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}
    </div>
  );
}

function EdaSection({ eda }: { eda: Eda }) {
  const q = eda.ratePerSqft.quantiles;
  const dist = ["p5", "p25", "p50", "p75", "p95"].map((k) => ({ q: k.replace("p", "P"), rate: Math.round(q[k]) }));
  const locs = eda.topLocalities.slice(0, 10).map((d) => ({ locality: d.value, count: d.count }));
  const corr = Object.entries(eda.correlationWithRate).filter(([, v]) => v !== null) as [string, number][];
  return (
    <Block title="Data exploration (listings used for training)">
      <p className="text-xs text-platinum/60">
        {eda.rows.raw} raw rows, {eda.rows.duplicatesRemoved} duplicates and {eda.rows.noUsableRateDropped} without a usable rate removed, {eda.rows.afterRateFilter} used. Median rate Rs {Math.round(q.p50).toLocaleString("en-IN")} per sq ft.
      </p>
      <div className="grid gap-6 lg:grid-cols-2">
        <div>
          <h4 className="text-xs font-bold text-platinum/70 mb-2">Rate per sq ft (Rs) at selected percentiles</h4>
          <div className="h-52" role="img" aria-label="Bar chart of rate per square foot percentiles">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dist} margin={{ top: 4, right: 8, left: 4, bottom: 0 }}>
                <CartesianGrid stroke={CHART_INK.grid} vertical={false} />
                <XAxis dataKey="q" tick={{ fill: CHART_INK.secondary, fontSize: 11 }} axisLine={{ stroke: CHART_INK.axis }} tickLine={false} />
                <YAxis tick={{ fill: CHART_INK.muted, fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip {...tooltipProps} formatter={(v: number) => [v.toLocaleString("en-IN"), "Rs per sq ft"]} />
                <Bar dataKey="rate" fill={CHART_SERIES[0]} radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div>
          <h4 className="text-xs font-bold text-platinum/70 mb-2">Listings per locality (top 10 of {eda.localityCount})</h4>
          <div style={{ height: locs.length * 24 + 24 }} role="img" aria-label="Bar chart of listings per locality">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={locs} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid stroke={CHART_INK.grid} horizontal={false} />
                <XAxis type="number" tick={{ fill: CHART_INK.muted, fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="locality" width={120} tick={{ fill: CHART_INK.secondary, fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip {...tooltipProps} formatter={(v: number) => [v, "Listings"]} />
                <Bar dataKey="count" fill={CHART_SERIES[1]} radius={[0, 3, 3, 0]} barSize={12} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
      <p className="text-[11px] text-platinum/40">
        Correlation with rate: {corr.map(([k, v]) => `${humanize(k)} ${v.toFixed(2)}`).join(", ")}.
      </p>
    </Block>
  );
}

function ConfusionHeatmap({ cm }: { cm: ModelResult["confusionMatrix"] }) {
  const { labels, matrix } = cm;
  return (
    <div className="overflow-x-auto">
      <div className="inline-grid gap-1 text-xs" style={{ gridTemplateColumns: `auto repeat(${labels.length}, minmax(56px, 1fr))` }}>
        <span />
        {labels.map((l) => (
          <span key={l} className="text-center text-platinum/60 font-semibold capitalize px-1">
            <span className="block text-[10px] text-platinum/35 font-normal">Predicted</span>
            {l.toLowerCase()}
          </span>
        ))}
        {matrix.map((row, i) => {
          const total = row.reduce((a, b) => a + b, 0) || 1;
          return (
            <React.Fragment key={labels[i]}>
              <span className="text-right text-platinum/60 font-semibold capitalize pr-2 self-center">
                <span className="text-[10px] text-platinum/35 font-normal">Actual </span>
                {labels[i].toLowerCase()}
              </span>
              {row.map((n, j) => {
                const share = n / total;
                return (
                  <div
                    key={j}
                    className="h-12 rounded-md flex flex-col items-center justify-center font-mono tabular-nums border border-white/[0.06]"
                    style={{ background: `rgba(57,135,229,${0.06 + share * 0.7})`, color: share > 0.5 ? "#fff" : CHART_INK.primary }}
                    title={`${n} of ${total} actual ${labels[i]} predicted as ${labels[j]} (${Math.round(share * 100)}%)`}
                  >
                    <span className="text-sm font-bold">{n}</span>
                    <span className="text-[10px] opacity-70">{Math.round(share * 100)}%</span>
                  </div>
                );
              })}
            </React.Fragment>
          );
        })}
      </div>
      <p className="text-[11px] text-platinum/40 mt-2">Each row adds up to 100%. Darker cells hold more of that row&apos;s listings. A strong model is dark along the diagonal.</p>
    </div>
  );
}

function ShapChart({ data }: { data: KindMetrics["globalShap"] }) {
  const rows = data.slice(0, 10).map((d) => ({ feature: humanize(d.feature), value: d.meanAbsShap }));
  return (
    <div style={{ height: rows.length * 28 + 28 }} role="img" aria-label="Bar chart of global SHAP feature importance">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid stroke={CHART_INK.grid} horizontal={false} />
          <XAxis type="number" tick={{ fill: CHART_INK.muted, fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis type="category" dataKey="feature" width={150} tick={{ fill: CHART_INK.secondary, fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip {...tooltipProps} formatter={(v: number) => [f3(v), "Mean |SHAP|"]} />
          <Bar dataKey="value" fill={CHART_SERIES[0]} radius={[0, 3, 3, 0]} barSize={14} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-3">
      <h3 className="font-sora text-sm font-bold text-platinum">{title}</h3>
      {children}
    </div>
  );
}

function KindSection({ m, eda, title, subtitle, icon, demo }: { m: KindMetrics | undefined; eda?: Eda | null; title: string; subtitle: string; icon: React.ReactNode; demo?: boolean }) {
  return (
    <section className="space-y-4">
      <div className="flex items-center gap-3">
        <span className="pi-icon-tile w-10 h-10 text-platinum/80">{icon}</span>
        <div>
          <h2 className="font-sora text-lg font-extrabold text-platinum tracking-tight">{title}</h2>
          <p className="text-xs text-platinum/45">{subtitle}</p>
        </div>
      </div>

      {!m ? (
        <div className="pi-card p-8 text-center text-xs text-platinum/50">This model has not been trained yet.</div>
      ) : (
        <div className="pi-card p-6 space-y-8">
          {demo && (
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 text-sm text-amber-200 flex gap-3">
              <FlaskConical className="w-5 h-5 flex-shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                <b>Demonstration only.</b> The labels this model learns come from PropIntel&apos;s own rule engine, so scores close to perfect are expected. They show that the model can copy the rules. They do not show that it can predict real-world risk.
              </p>
            </div>
          )}

          <div className="space-y-2 text-xs text-platinum/70">
            <p>{m.description}</p>
            <p className="text-platinum/45">
              Classes: <span className="capitalize">{m.classes.map((c) => c.toLowerCase()).join(", ")}</span> · Labels from: {m.labelSource === "real" ? "real data" : "the rule engine"} · Version {m.version} · Trained {new Date(m.trainedAt).toLocaleDateString("en-IN")}
            </p>
            {!demo && m.caveats.find((c) => c.startsWith("Tier thresholds")) && (
              <p className="pi-surface p-2.5 text-platinum/60">{m.caveats.find((c) => c.startsWith("Tier thresholds"))}</p>
            )}
          </div>

          <Block title="Data split">
            <div className="grid grid-cols-3 gap-3">
              {(["train", "validation", "test"] as const).map((k) => (
                <div key={k} className="pi-surface p-3">
                  <div className="text-[11px] text-platinum/45 font-semibold capitalize">{k}</div>
                  <div className="font-sora text-xl font-extrabold text-platinum tabular-nums">{m.split[k]}</div>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-platinum/40">{m.split.method}</p>
          </Block>

          <Block title="Model comparison">
            <div className="grid gap-6 lg:grid-cols-2">
              <ComparisonChart m={m} split="validation" />
              <ComparisonChart m={m} split="test" />
            </div>
            <p className="text-xs text-platinum/70">
              Selected: <b className="text-platinum capitalize">{modelName(m.selected)}</b>, chosen on {m.selectionReason}. The test split was not used to choose.
            </p>
            <MetricsTable m={m} />
          </Block>

          <Block title={`Per-class precision, recall and F1 · ${modelName(m.selected)}`}>
            <PerClassTable model={m.models.find((x) => x.name === m.selected) ?? m.models[0]} />
          </Block>

          <div className="grid gap-8 lg:grid-cols-2">
            <Block title={`Test confusion matrix · ${modelName(m.selected)}`}>
              <ConfusionHeatmap cm={m.models.find((x) => x.name === m.selected)?.confusionMatrix ?? m.models[0].confusionMatrix} />
            </Block>
            <Block title="What the model relies on (global SHAP)">
              <ShapChart data={m.globalShap} />
              <p className="text-[11px] text-platinum/40">Average size of each feature&apos;s effect on predictions. Bigger means more influence.</p>
            </Block>
          </div>

          {eda && <EdaSection eda={eda} />}

          <Block title="Caveats">
            <ul className="space-y-1.5 text-xs text-platinum/65 list-disc pl-4 leading-relaxed">
              {m.caveats.map((c, i) => (
                <li key={i}>{c}</li>
              ))}
            </ul>
            {m.imbalanceHandling && <p className="text-[11px] text-platinum/40">Class imbalance: {m.imbalanceHandling}.</p>}
          </Block>
        </div>
      )}
    </section>
  );
}

export default function MlModelsPage() {
  const { data, error, loading } = useAuthedGet<{ models: { price_tier?: KindMetrics; rule_surrogate?: KindMetrics }; eda?: Eda | null }>("/api/ml/models");

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-sora text-2xl font-extrabold text-platinum tracking-tight flex items-center gap-2.5">
          <span className="pi-icon-tile w-9 h-9 text-platinum/80">
            <BrainCircuit className="w-5 h-5" />
          </span>
          ML Models
        </h1>
        <p className="text-xs text-platinum/45 mt-1">How the prediction models were trained and how well they score. All figures come from the latest training run.</p>
      </div>

      {loading ? (
        <Loading text="Loading model results…" />
      ) : error ? (
        <ErrorNote text={error} />
      ) : !data?.models.price_tier && !data?.models.rule_surrogate ? (
        <div className="pi-card p-8 text-center text-xs text-platinum/50">No models have been trained yet.</div>
      ) : (
        <>
          <KindSection m={data.models.price_tier} eda={data.eda} title="Price tier — trained on real Kaggle prices" subtitle="Predicts whether a listing's asking rate is low, fair or high" icon={<Database className="w-5 h-5" />} />
          <KindSection m={data.models.rule_surrogate} title="Rule surrogate — demonstration only" subtitle="Copies the rule engine's risk level" icon={<FlaskConical className="w-5 h-5" />} demo />
        </>
      )}
    </div>
  );
}
