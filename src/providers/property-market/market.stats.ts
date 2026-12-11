// Pure statistics for the property-market page. No database, no network.

export const CAVEAT = "Historical listing snapshot (Kaggle), asking prices, not verified market prices. Not live data.";
export const MIN_COMPARABLES = 5;

export interface Listing {
  id: string;
  title: string;
  locality: string;
  type: string;
  rate: number; // asking price per sq ft
  area: number | null;
  price: number | null;
}

export interface RateStats { count: number; median: number; p25: number; p75: number; iqr: number; p10: number; p90: number; min: number; max: number }

/** Linear-interpolated quantile of a sorted array. */
export function quantile(sorted: number[], q: number): number {
  if (!sorted.length) return NaN;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos), hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

export function rateStats(rates: number[]): RateStats | null {
  if (!rates.length) return null;
  const s = [...rates].sort((a, b) => a - b);
  const r = (x: number) => Math.round(x);
  const p25 = quantile(s, 0.25), p75 = quantile(s, 0.75);
  return { count: s.length, median: r(quantile(s, 0.5)), p25: r(p25), p75: r(p75), iqr: r(p75 - p25), p10: r(quantile(s, 0.1)), p90: r(quantile(s, 0.9)), min: r(s[0]), max: r(s[s.length - 1]) };
}

export type AnomalyLabel = "in_line" | "unusual" | "outlier" | "insufficient_data";
export interface Anomaly { label: AnomalyLabel; robustZ: number | null; median: number | null; mad: number | null; comparableCount: number }

/** Robust z-score: 0.6745 * (x - median) / MAD. |z| < 2 in line, < 3.5 unusual, otherwise outlier. */
export function anomalyScore(rate: number, comparableRates: number[]): Anomaly {
  const n = comparableRates.length;
  if (n < MIN_COMPARABLES) return { label: "insufficient_data", robustZ: null, median: n ? Math.round(quantile([...comparableRates].sort((a, b) => a - b), 0.5)) : null, mad: null, comparableCount: n };
  const s = [...comparableRates].sort((a, b) => a - b);
  const med = quantile(s, 0.5);
  const mad = quantile(s.map((v) => Math.abs(v - med)).sort((a, b) => a - b), 0.5);
  // identical rates give MAD 0; fall back to the mean absolute deviation so one cheaper listing is not "infinite"
  const scale = mad > 0 ? mad / 0.6745 : (s.reduce((a, v) => a + Math.abs(v - med), 0) / n) * 1.2533;
  if (!(scale > 0)) return { label: rate === med ? "in_line" : "outlier", robustZ: null, median: Math.round(med), mad: 0, comparableCount: n };
  const z = (rate - med) / scale;
  const a = Math.abs(z);
  return { label: a < 2 ? "in_line" : a < 3.5 ? "unusual" : "outlier", robustZ: Math.round(z * 100) / 100, median: Math.round(med), mad: Math.round(mad), comparableCount: n };
}

export interface ComparableSet { listings: Listing[]; scope: "locality_and_type" | "city_same_type" | "city_all_types"; note: string | null }

/** Same locality and type, area within 30%; widens to the whole city when that leaves fewer than MIN_COMPARABLES. */
export function pickComparables(pool: Listing[], subject: { id: string; locality: string; type: string; area: number | null }): ComparableSet {
  const others = pool.filter((l) => l.id !== subject.id);
  const near = (l: Listing) => subject.area == null || l.area == null || Math.abs(l.area - subject.area) / subject.area <= 0.3;
  const sameType = others.filter((l) => l.type === subject.type && near(l));
  const local = sameType.filter((l) => l.locality === subject.locality);
  if (local.length >= MIN_COMPARABLES) return { listings: local, scope: "locality_and_type", note: null };
  if (sameType.length >= MIN_COMPARABLES) {
    return { listings: sameType, scope: "city_same_type", note: `Only ${local.length} similar listing${local.length === 1 ? "" : "s"} in ${subject.locality}, so comparables come from all of Pune.` };
  }
  const anyType = others.filter(near);
  return { listings: anyType, scope: "city_all_types", note: `Only ${sameType.length} similar listing${sameType.length === 1 ? "" : "s"} of this type in Pune, so comparables include other property types.` };
}

export function histogram(rates: number[], bins = 12): { from: number; to: number; count: number }[] {
  if (rates.length < 2) return [];
  const s = [...rates].sort((a, b) => a - b);
  // clip to P1..P99 so a few extreme listings do not flatten the chart
  const lo = quantile(s, 0.01), hi = quantile(s, 0.99);
  if (!(hi > lo)) return [];
  const w = (hi - lo) / bins;
  const out = Array.from({ length: bins }, (_, i) => ({ from: Math.round(lo + i * w), to: Math.round(lo + (i + 1) * w), count: 0 }));
  for (const v of s) if (v >= lo && v <= hi) out[Math.min(bins - 1, Math.floor((v - lo) / w))].count++;
  return out;
}
