import { describe, it, expect } from "vitest";
import { rateStats, anomalyScore, pickComparables, histogram, type Listing } from "@/providers/property-market/market.stats";

const L = (id: string, locality: string, type: string, rate: number, area = 1000): Listing => ({ id, title: id, locality, type, rate, area, price: rate * area });

describe("rateStats", () => {
  it("computes median, IQR and percentiles", () => {
    const s = rateStats([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => v * 1000))!;
    expect(s.count).toBe(10);
    expect(s.median).toBe(5500);
    expect(s.p25).toBe(3250);
    expect(s.p75).toBe(7750);
    expect(s.iqr).toBe(4500);
    expect(s.p10).toBe(1900);
    expect(s.p90).toBe(9100);
  });
  it("returns null for no data", () => expect(rateStats([])).toBeNull());
});

describe("anomalyScore", () => {
  const comps = [9000, 9500, 10000, 10000, 10500, 11000, 9800];
  it("labels in-line, unusual and outlier by robust z", () => {
    expect(anomalyScore(10000, comps).label).toBe("in_line");
    expect(anomalyScore(12500, comps).label).toBe("unusual");
    expect(anomalyScore(30000, comps).label).toBe("outlier");
    expect(anomalyScore(30000, comps).comparableCount).toBe(7);
  });
  it("is not fooled by one extreme comparable", () => {
    expect(anomalyScore(10000, [...comps, 90000]).label).toBe("in_line");
  });
  it("handles identical comparables without dividing by zero", () => {
    expect(anomalyScore(8000, [8000, 8000, 8000, 8000, 8000]).label).toBe("in_line");
    expect(anomalyScore(9000, [8000, 8000, 8000, 8000, 8000]).label).toBe("outlier");
  });
  it("says so when there are too few comparables", () => {
    const a = anomalyScore(10000, [9000, 11000]);
    expect(a.label).toBe("insufficient_data");
    expect(a.robustZ).toBeNull();
  });
});

describe("pickComparables", () => {
  const pool = [
    ...Array.from({ length: 6 }, (_, i) => L(`k${i}`, "Kharadi", "Flat", 9000 + i * 100, 1000 + i * 50)),
    L("kbig", "Kharadi", "Flat", 9000, 3000),
    ...Array.from({ length: 6 }, (_, i) => L(`w${i}`, "Wakad", "Flat", 7000 + i * 100)),
    L("kvilla", "Kharadi", "Bungalow", 20000),
  ];
  it("uses same locality, type and area within 30%", () => {
    const r = pickComparables(pool, { id: "me", locality: "Kharadi", type: "Flat", area: 1000 });
    expect(r.scope).toBe("locality_and_type");
    expect(r.listings.map((l) => l.id)).toEqual(["k0", "k1", "k2", "k3", "k4", "k5"]);
    expect(r.note).toBeNull();
  });
  it("excludes the property itself", () => {
    expect(pickComparables(pool, { id: "k0", locality: "Kharadi", type: "Flat", area: 1000 }).listings.some((l) => l.id === "k0")).toBe(false);
  });
  it("falls back to the whole city with a note when the locality is thin", () => {
    const r = pickComparables(pool, { id: "me", locality: "Baner", type: "Flat", area: 1000 });
    expect(r.scope).toBe("city_same_type");
    expect(r.note).toMatch(/all of Pune/);
  });
  it("falls back to any type when the type is thin", () => {
    const r = pickComparables(pool, { id: "me", locality: "Kharadi", type: "Residential plot", area: 1000 });
    expect(r.scope).toBe("city_all_types");
    expect(r.note).toMatch(/other property types/);
  });
});

describe("histogram", () => {
  it("bins rates and ignores the extreme tails", () => {
    const h = histogram([...Array.from({ length: 98 }, (_, i) => 5000 + i * 10), 1, 1_000_000], 4);
    expect(h).toHaveLength(4);
    expect(h.reduce((a, b) => a + b.count, 0)).toBeGreaterThan(90);
  });
});
