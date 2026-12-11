import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const fetchExternal = vi.hoisted(() => vi.fn());
const failWith = vi.hoisted(() => ({ err: null as unknown }));
vi.mock("@/lib/external/http", async () => {
  class ExternalError extends Error {
    constructor(readonly provider: string, readonly code: string, message: string, readonly status?: number) { super(message); }
  }
  return { fetchExternal: (...a: unknown[]) => { if (failWith.err) return Promise.reject(failWith.err); return fetchExternal(...a); }, ExternalError };
});

import { buildQueries, geocode, normaliseQuery } from "@/providers/maps/nominatim";
import { ExternalError } from "@/lib/external/http";

const hit = { lat: "18.55", lon: "73.94", display_name: "Kharadi, Pune", osm_type: "relation", osm_id: 7, importance: 0.4, category: "place", type: "suburb" };

beforeEach(() => { fetchExternal.mockReset(); failWith.err = null; });
afterEach(() => { delete process.env.NOMINATIM_EMAIL; delete process.env.NOMINATIM_USER_AGENT; delete process.env.ENABLE_OSM; });

describe("buildQueries", () => {
  it("uses place fields only and drops survey numbers", () => {
    const q = buildQueries({ line1: "Survey No. 233/10, Gaonkhadi", locality: "Gaonkhadi", city: "Ratnagiri", state: "Maharashtra", postalCode: "415612" });
    expect(q[0]).toBe("Gaonkhadi, Ratnagiri, Maharashtra 415612");
    expect(q.join(" ")).not.toMatch(/233/);
  });
  it("tries the specific query then a coarse one", () => {
    expect(buildQueries({ line1: "Acolade", locality: "Kharadi", city: "Pune", state: "Maharashtra" })).toEqual(["Acolade, Kharadi, Pune, Maharashtra", "Kharadi, Pune, Maharashtra"]);
  });
  it("normalises for cache keys", () => {
    expect(normaliseQuery("  Acolade,  KHARADI ")).toBe("acolade kharadi");
  });
});

describe("geocode", () => {
  it("restricts to India, sets the user agent, spacing and a 30 day cache", async () => {
    fetchExternal.mockResolvedValue({ data: [hit], cached: false, fetchedAt: "2026-01-01T00:00:00Z" });
    const r = await geocode({ line1: "Acolade", locality: "Kharadi", city: "Pune", state: "Maharashtra" });
    const [url, opts] = fetchExternal.mock.calls[0];
    expect(url).toContain("countrycodes=in");
    expect(url).toContain("viewbox=");
    expect(url).not.toContain("email=");
    expect(opts).toMatchObject({ provider: "nominatim", minIntervalMs: 1100, headers: { "User-Agent": "PropIntel academic prototype" } });
    expect(opts.cacheTtlMs).toBe(30 * 24 * 3600 * 1000);
    expect(opts.cacheKey).toBe("acolade kharadi pune maharashtra|pune");
    expect(r).toMatchObject({ lat: 18.55, lon: 73.94, precision: "locality", live: true });
    expect(r!.attribution).toMatch(/OpenStreetMap/);
  });
  it("adds email and a custom user agent only when configured", async () => {
    process.env.NOMINATIM_EMAIL = "a@b.test";
    process.env.NOMINATIM_USER_AGENT = "Custom UA";
    fetchExternal.mockResolvedValue({ data: [hit], cached: true, fetchedAt: "x" });
    const r = await geocode({ locality: "Kharadi", city: "Pune" });
    expect(fetchExternal.mock.calls[0][0]).toContain("email=a%40b.test");
    expect(fetchExternal.mock.calls[0][1].headers["User-Agent"]).toBe("Custom UA");
    expect(r!.cached).toBe(true);
  });
  it("falls back to the coarse query, then returns null on empty results", async () => {
    fetchExternal.mockResolvedValue({ data: [], cached: false, fetchedAt: "x" });
    expect(await geocode({ line1: "Acolade", locality: "Kharadi", city: "Pune" })).toBeNull();
    expect(fetchExternal).toHaveBeenCalledTimes(2);
  });
  it("passes a rate-limit error through", async () => {
    failWith.err = new ExternalError("nominatim", "RATE_LIMITED", "HTTP 429", 429);
    let err: any;
    try { await geocode({ locality: "Kharadi", city: "Pune" }); } catch (e) { err = e; }
    expect(err).toBeDefined(); expect(String(err.code)).toBe("RATE_LIMITED");
  });
  it("refuses when OSM is switched off", async () => {
    process.env.ENABLE_OSM = "false";
    await expect(geocode({ locality: "Kharadi" })).rejects.toThrow(/switched off/);
    expect(fetchExternal).not.toHaveBeenCalled();
  });
});
