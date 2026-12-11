"use client";

import React, { useEffect, useState } from "react";
import { BarChart3, AlertTriangle, Search } from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { useAuth } from "@/lib/auth/auth-provider";
import { CHART_SERIES, CHART_INK, CHART_TOOLTIP_STYLE, CHART_TOOLTIP_LABEL_STYLE, CHART_TOOLTIP_ITEM_STYLE } from "@/lib/chart-theme";
import { ErrorNote, Loading, useAuthedGet } from "@/components/intel/panels";
import { MarketPanel, type Stats } from "@/components/intel/market-panel";

interface Group { name: string; stats: Stats }
interface Summary {
  caveat: string;
  listingCount: number;
  overall: Stats | null;
  distribution: { from: number; to: number; count: number }[];
  byLocality: Group[];
  byType: Group[];
  localities: string[];
  types: string[];
}

const rs = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const tooltipProps = { contentStyle: CHART_TOOLTIP_STYLE, labelStyle: CHART_TOOLTIP_LABEL_STYLE, itemStyle: CHART_TOOLTIP_ITEM_STYLE, cursor: { fill: "rgba(255,255,255,0.04)" } };
const axis = { tick: { fill: CHART_INK.secondary, fontSize: 11 }, axisLine: { stroke: CHART_INK.axis }, tickLine: false } as const;
const selectCls = "pi-input rounded-xl px-3 py-2 text-xs bg-transparent text-platinum focus:outline-none";

function GroupChart({ title, rows, color, height }: { title: string; rows: Group[]; color: string; height: number }) {
  const data = rows.map((g) => ({ name: g.name, median: g.stats.median, count: g.stats.count, range: `${rs(g.stats.p25)} to ${rs(g.stats.p75)}` }));
  return (
    <div className="pi-card p-5 space-y-2">
      <h2 className="font-sora text-sm font-bold text-platinum/85">{title}</h2>
      {data.length === 0 ? <p className="text-xs text-platinum/45">Not enough listings for this filter.</p> : (
        <div style={{ height }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid stroke={CHART_INK.grid} horizontal={false} />
              <XAxis type="number" tick={{ fill: CHART_INK.muted, fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => `${v / 1000}k`} />
              <YAxis type="category" dataKey="name" width={130} tick={{ fill: CHART_INK.secondary, fontSize: 11 }} axisLine={false} tickLine={false} interval={0} />
              <Tooltip {...tooltipProps} formatter={(v: number, _n, item: any) => [`${rs(v)} (${item.payload.count} listings, middle half ${item.payload.range})`, "Median per sq ft"]} />
              <Bar dataKey="median" fill={color} radius={[0, 3, 3, 0]} barSize={12} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

function PropertyPicker() {
  const { getAccessToken } = useAuth();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<{ id: string; title: string }[]>([]);
  const [picked, setPicked] = useState<{ id: string; title: string } | null>(null);

  useEffect(() => {
    if (q.trim().length < 2) return setResults([]);
    const t = setTimeout(async () => {
      try {
        const token = getAccessToken();
        const res = await fetch(`/api/properties?limit=8&q=${encodeURIComponent(q.trim())}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
        const j = await res.json();
        setResults(j.success ? (j.data?.properties ?? []).map((p: any) => ({ id: p.id, title: p.title })) : []);
      } catch { setResults([]); }
    }, 300);
    return () => clearTimeout(t);
  }, [q, getAccessToken]);

  return (
    <section className="pi-card p-5 space-y-4">
      <h2 className="font-sora text-sm font-bold text-platinum/85">Compare one property</h2>
      <div className="pi-input relative flex items-center rounded-xl max-w-md">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-platinum/35 pointer-events-none" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by title or locality, e.g. Kharadi" aria-label="Search properties"
          className="w-full pl-10 pr-4 py-2.5 text-xs bg-transparent text-platinum placeholder-platinum/30 focus:outline-none" />
      </div>
      {results.length > 0 && (
        <ul className="pi-surface divide-y divide-white/[0.06] max-w-md text-xs">
          {results.map((r) => (
            <li key={r.id}><button onClick={() => { setPicked(r); setResults([]); setQ(""); }} className="w-full text-left px-3 py-2 text-platinum/75 hover:text-platinum hover:bg-white/[0.04] truncate">{r.title}</button></li>
          ))}
        </ul>
      )}
      {picked && (
        <div className="space-y-3">
          <p className="text-xs text-platinum/60">Showing <span className="font-bold text-platinum">{picked.title}</span></p>
          <MarketPanel key={picked.id} propertyId={picked.id} />
        </div>
      )}
    </section>
  );
}

export default function MarketPage() {
  const [locality, setLocality] = useState("");
  const [type, setType] = useState("");
  const qs = new URLSearchParams({ ...(locality && { locality }), ...(type && { type }) }).toString();
  const { data, error, loading } = useAuthedGet<Summary>(`/api/market/summary${qs ? `?${qs}` : ""}`);
  // keep the option lists stable while a filter is applied
  const [options, setOptions] = useState<{ localities: string[]; types: string[] }>({ localities: [], types: [] });
  useEffect(() => { if (data && !options.localities.length) setOptions({ localities: data.localities, types: data.types }); }, [data, options.localities.length]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-sora text-2xl font-extrabold text-platinum tracking-tight flex items-center gap-2.5">
          <span className="pi-icon-tile w-9 h-9 text-platinum/80"><BarChart3 className="w-5 h-5" /></span>
          Property Market Analysis
        </h1>
        <p className="text-xs text-platinum/45 mt-1 max-w-prose">Asking price per square foot across Pune localities and property types, with comparables for a single property.</p>
      </div>

      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-300 flex gap-2">
        <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-px" />
        <span>Historical listing snapshot (Kaggle), asking prices, not verified market prices. This is not live market data and says nothing about what properties sold for.</span>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <select value={locality} onChange={(e) => setLocality(e.target.value)} className={selectCls} aria-label="Locality">
          <option className="bg-[#14151b]" value="">All localities</option>
          {options.localities.map((l) => <option className="bg-[#14151b]" key={l} value={l}>{l}</option>)}
        </select>
        <select value={type} onChange={(e) => setType(e.target.value)} className={selectCls} aria-label="Property type">
          <option className="bg-[#14151b]" value="">All property types</option>
          {options.types.map((t) => <option className="bg-[#14151b]" key={t} value={t}>{t}</option>)}
        </select>
        {data?.overall && (
          <p className="text-xs text-platinum/60 tabular-nums">
            {data.overall.count.toLocaleString("en-IN")} listings, median <b className="text-platinum">{rs(data.overall.median)}</b> per sq ft, middle half {rs(data.overall.p25)} to {rs(data.overall.p75)}, P10 to P90 {rs(data.overall.p10)} to {rs(data.overall.p90)}
          </p>
        )}
      </div>

      {loading ? <Loading text="Loading market statistics…" /> : error ? <ErrorNote text={error} /> : data && (
        <>
          <div className="grid gap-6 lg:grid-cols-2">
            <GroupChart title="Median rate by locality (localities with 5+ listings)" rows={data.byLocality.slice(0, 15)} color={CHART_SERIES[0]} height={Math.max(160, Math.min(15, data.byLocality.length) * 26)} />
            <div className="space-y-6">
              <GroupChart title="Median rate by property type" rows={data.byType} color={CHART_SERIES[2]} height={Math.max(120, data.byType.length * 34)} />
              <div className="pi-card p-5 space-y-2">
                <h2 className="font-sora text-sm font-bold text-platinum/85">Distribution of asking rates</h2>
                {data.distribution.length === 0 ? <p className="text-xs text-platinum/45">Not enough listings for this filter.</p> : (
                  <div style={{ height: 200 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data.distribution.map((b) => ({ label: `${Math.round(b.from / 1000)}k`, range: `${rs(b.from)} to ${rs(b.to)}`, count: b.count }))} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
                        <CartesianGrid stroke={CHART_INK.grid} vertical={false} />
                        <XAxis dataKey="label" {...axis} />
                        <YAxis tick={{ fill: CHART_INK.muted, fontSize: 11 }} axisLine={false} tickLine={false} />
                        <Tooltip {...tooltipProps} formatter={(v: number, _n, item: any) => [v, `Listings at ${item.payload.range}`]} labelFormatter={() => ""} />
                        <Bar dataKey="count" fill={CHART_SERIES[1]} radius={[3, 3, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
                <p className="text-[11px] text-platinum/40">Rate per sq ft, ₹ thousands. The lowest and highest 1% are left off the chart.</p>
              </div>
            </div>
          </div>
          <PropertyPicker />
        </>
      )}
    </div>
  );
}
