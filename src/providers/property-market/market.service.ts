import "server-only";
import { prisma } from "@/lib/db/client";
import { CAVEAT, Listing, anomalyScore, histogram, pickComparables, rateStats } from "./market.stats";

export * from "./market.stats";

const SOURCE = { source: "kaggle:shubham001official/pune-real-estate-listings-dataset", live: false as const, caveat: CAVEAT };

/** The Kaggle listings for a tenant, one row per distinct listing (scraper repeats and synthetic re-listings are dropped). */
export async function loadListings(tenantId: string): Promise<Listing[]> {
  const rows = await prisma.property.findMany({
    where: { tenantId, deletedAt: null, metadata: { contains: "kaggle:" } },
    select: { id: true, title: true, price: true, areaSqft: true, metadata: true, propertyType: { select: { name: true } } },
  });
  const seen = new Set<string>();
  const out: Listing[] = [];
  for (const r of rows) {
    let m: any = {};
    try { m = JSON.parse(r.metadata || "{}"); } catch { continue; }
    if (!String(m.source ?? "").startsWith("kaggle:")) continue;
    const rate = Number(m.ratePerSqft) || (r.price && r.areaSqft ? r.price / r.areaSqft : 0);
    if (!(rate > 0) || !m.village) continue;
    const key = `${m.sourceTitle}|${r.price}|${r.areaSqft}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ id: r.id, title: r.title, locality: m.village, type: r.propertyType.name, rate: Math.round(rate), area: r.areaSqft, price: r.price });
  }
  return out;
}

const groupStats = (ls: Listing[], by: (l: Listing) => string, minCount: number) => {
  const g = new Map<string, number[]>();
  for (const l of ls) g.set(by(l), [...(g.get(by(l)) ?? []), l.rate]);
  return [...g].map(([name, rates]) => ({ name, stats: rateStats(rates)! })).filter((x) => x.stats.count >= minCount).sort((a, b) => b.stats.median - a.stats.median);
};

export async function marketSummary(tenantId: string, filter: { locality?: string; type?: string }) {
  const all = await loadListings(tenantId);
  const sel = all.filter((l) => (!filter.locality || l.locality === filter.locality) && (!filter.type || l.type === filter.type));
  return {
    ...SOURCE, retrievedAt: new Date().toISOString(),
    filter, listingCount: all.length,
    overall: rateStats(sel.map((l) => l.rate)),
    distribution: histogram(sel.map((l) => l.rate)),
    byLocality: groupStats(all.filter((l) => !filter.type || l.type === filter.type), (l) => l.locality, 5),
    byType: groupStats(all.filter((l) => !filter.locality || l.locality === filter.locality), (l) => l.type, 1),
    localities: [...new Set(all.map((l) => l.locality))].sort(),
    types: [...new Set(all.map((l) => l.type))].sort(),
  };
}

/** Comparables and a statistical anomaly check for one property; null when the property is not found. */
export async function propertyComparables(tenantId: string, propertyId: string) {
  const p = await prisma.property.findFirst({
    where: { id: propertyId, tenantId, deletedAt: null },
    select: { id: true, title: true, price: true, areaSqft: true, metadata: true, propertyType: { select: { name: true } } },
  });
  if (!p) return null;
  let m: any = {};
  try { m = JSON.parse(p.metadata || "{}"); } catch { /* none */ }
  const rate = Number(m.ratePerSqft) || (p.price && p.areaSqft ? p.price / p.areaSqft : null);
  const inDataset = String(m.source ?? "").startsWith("kaggle:");
  const ml = await prisma.mlPrediction.findFirst({ where: { propertyId, tenantId, modelKind: "price_tier" } });
  let mlFeatures: any = {};
  try { mlFeatures = JSON.parse(ml?.features || "{}"); } catch { /* none */ }
  const mlView = ml ? { label: ml.label, anomaly: mlFeatures.anomaly ?? null, note: ml.note, source: "ML price-tier model (separate from the statistics above)" } : null;

  const base = { ...SOURCE, retrievedAt: new Date().toISOString(), property: { id: p.id, title: p.title, locality: m.village ?? null, type: p.propertyType.name, area: p.areaSqft, rate: rate ? Math.round(rate) : null }, mlView };
  if (!m.village || !rate) {
    return { ...base, comparables: [], scope: null, stats: null, anomaly: null, note: "This property has no listed rate or locality in the dataset, so there is nothing to compare." };
  }
  const set = pickComparables(await loadListings(tenantId), { id: p.id, locality: m.village, type: p.propertyType.name, area: p.areaSqft });
  const areaGap = (l: Listing) => (p.areaSqft && l.area ? Math.abs(l.area - p.areaSqft) : 0);
  return {
    ...base,
    scope: set.scope,
    note: [set.note, inDataset ? null : "This property is not itself a dataset listing; its rate is compared against the snapshot."].filter(Boolean).join(" ") || null,
    stats: rateStats(set.listings.map((l) => l.rate)),
    anomaly: anomalyScore(rate, set.listings.map((l) => l.rate)),
    comparables: [...set.listings].sort((a, b) => areaGap(a) - areaGap(b)).slice(0, 10),
  };
}
