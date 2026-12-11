"use client";

import React from "react";
import { ErrorNote, Loading, useAuthedGet } from "@/components/intel/panels";

export interface Listing { id: string; title: string; locality: string; type: string; rate: number; area: number | null; price: number | null }
export interface Stats { count: number; median: number; p25: number; p75: number; iqr: number; p10: number; p90: number }
export interface Comparables {
  caveat: string;
  property: { id: string; title: string; locality: string | null; type: string; area: number | null; rate: number | null };
  scope: string | null;
  note: string | null;
  stats: Stats | null;
  anomaly: { label: "in_line" | "unusual" | "outlier" | "insufficient_data"; robustZ: number | null; median: number | null; comparableCount: number } | null;
  comparables: Listing[];
  mlView: { label: string; anomaly: string | null; note: string | null } | null;
}

const rs = (n: number | null | undefined) => (n == null ? "—" : `₹${Math.round(n).toLocaleString("en-IN")}`);
const LABEL = {
  in_line: { text: "In line with comparables", cls: "bg-emerald-500/12 text-emerald-400" },
  unusual: { text: "Unusual", cls: "bg-amber-500/12 text-amber-300" },
  outlier: { text: "Outlier", cls: "bg-rose-500/12 text-rose-300" },
  insufficient_data: { text: "Not enough comparables", cls: "bg-white/[0.06] text-platinum/60" },
} as const;
const ML_LABEL: Record<string, string> = { in_line: "in line", somewhat_unusual: "somewhat unusual", far_from: "far from similar listings" };

export function ComparablesView({ d }: { d: Comparables }) {
  const a = d.anomaly ? LABEL[d.anomaly.label] : null;
  return (
    <div className="space-y-4 text-xs">
      <p className="rounded-xl border border-amber-500/25 bg-amber-500/10 text-amber-300 p-3 leading-relaxed">{d.caveat}</p>
      {d.note && <p className="text-platinum/60">{d.note}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="pi-surface p-3 space-y-1.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-platinum/40">Statistical check (median and MAD)</p>
          <p className="text-platinum/80">This property: <span className="font-bold text-platinum tabular-nums">{rs(d.property.rate)}</span> per sq ft</p>
          {a && d.anomaly && (
            <p className="flex flex-wrap items-center gap-2">
              <span className={`pi-pill border-transparent text-[10px] px-2 py-0.5 ${a.cls}`}>{a.text}</span>
              <span className="text-platinum/50">{d.anomaly.comparableCount} comparables{d.anomaly.robustZ != null ? `, robust z ${d.anomaly.robustZ}` : ""}</span>
            </p>
          )}
          {d.stats && <p className="text-platinum/55 tabular-nums">Comparables: median {rs(d.stats.median)}, middle half {rs(d.stats.p25)} to {rs(d.stats.p75)}, P10 to P90 {rs(d.stats.p10)} to {rs(d.stats.p90)}</p>}
        </div>
        <div className="pi-surface p-3 space-y-1.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-platinum/40">The ML model&apos;s view</p>
          {d.mlView ? (
            <>
              <p className="text-platinum/80">Predicted tier <span className="font-bold capitalize">{d.mlView.label.toLowerCase()}</span>{d.mlView.anomaly ? `; listed price is ${ML_LABEL[d.mlView.anomaly] ?? d.mlView.anomaly}` : ""}.</p>
              <p className="text-platinum/45">Separate from the statistics on the left; the two can disagree.</p>
            </>
          ) : <p className="text-platinum/50">No ML prediction stored for this property.</p>}
        </div>
      </div>
      {d.comparables.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead><tr className="text-platinum/40 text-[10px] uppercase tracking-wider"><th className="py-1.5 pr-3 font-bold">Listing</th><th className="pr-3 font-bold">Locality</th><th className="pr-3 font-bold text-right">Area</th><th className="font-bold text-right">Rate / sq ft</th></tr></thead>
            <tbody className="divide-y divide-white/[0.06]">
              {d.comparables.map((c) => (
                <tr key={c.id} className="text-platinum/75">
                  <td className="py-1.5 pr-3 max-w-[260px] truncate" title={c.title}>{c.title}</td>
                  <td className="pr-3">{c.locality}</td>
                  <td className="pr-3 text-right tabular-nums">{c.area ? Math.round(c.area).toLocaleString("en-IN") : "—"}</td>
                  <td className="text-right tabular-nums font-semibold text-platinum">{rs(c.rate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/** Comparables and anomaly check for one property, from the historical Kaggle snapshot. */
export function MarketPanel({ propertyId }: { propertyId: string }) {
  const { data, error, loading } = useAuthedGet<Comparables>(`/api/market/comparables?propertyId=${encodeURIComponent(propertyId)}`);
  if (loading) return <Loading text="Finding comparables…" />;
  if (error) return <ErrorNote text={error} />;
  return data ? <ComparablesView d={data} /> : null;
}
