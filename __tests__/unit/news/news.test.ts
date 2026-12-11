import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const fetchExternal = vi.hoisted(() => vi.fn());
const findFirst = vi.hoisted(() => vi.fn());
const { MockExternalError } = vi.hoisted(() => ({
  MockExternalError: class extends Error {
    constructor(readonly provider: string, readonly code: string, message: string, readonly status?: number) { super(message); }
  },
}));
vi.mock("@/lib/external/http", () => ({ fetchExternal, ExternalError: MockExternalError }));
vi.mock("@/lib/db/client", () => ({ prisma: { providerRun: { findFirst } } }));

import { searchGdelt } from "@/providers/news/gdelt";
import { searchNewsApi } from "@/providers/news/newsapi";
import { searchNews } from "@/providers/news/search";
import { buildQuery, canonicalUrl, dedupe } from "@/providers/news/normalize";
import { propertyTerms } from "@/providers/news/property-query";
import { checks } from "@/providers/news";

const gdeltBody = JSON.stringify({ articles: [
  { url: "https://www.example.com/a/?utm=1", title: "Pune builder fined - Example", domain: "example.com", language: "English", seendate: "20260105T101500Z" },
  { url: "https://other.in/b", title: "Land dispute in Baner", domain: "other.in", language: "English", seendate: "20260106T000000Z" },
] });
const newsApiBody = { articles: [
  { url: "https://example.com/a", title: "Pune builder fined", source: { name: "Example" }, publishedAt: "2026-01-05T10:15:00Z" },
  { url: "https://third.com/c", title: "Pune RERA update", source: { name: "Third" }, publishedAt: "2026-01-07T00:00:00Z" },
] };

beforeEach(() => { process.env.NEWS_API_KEY = "test-key"; fetchExternal.mockReset(); findFirst.mockReset(); });
afterEach(() => { delete process.env.NEWS_API_KEY; delete process.env.ENABLE_GDELT; });

describe("parsing", () => {
  it("normalises GDELT articles", async () => {
    fetchExternal.mockResolvedValue({ data: gdeltBody, cached: false, fetchedAt: "2026-01-08T00:00:00Z" });
    const { articles } = await searchGdelt({ query: "Pune", topic: "real-estate" });
    expect(articles).toHaveLength(2);
    expect(articles[0]).toMatchObject({ provider: "gdelt", live: true, sourceDomain: "example.com", language: "en", publishedAt: "2026-01-05T10:15:00Z", retrievedAt: "2026-01-08T00:00:00Z" });
    const url = fetchExternal.mock.calls[0][0] as string;
    expect(url).toContain("mode=artlist");
    expect(decodeURIComponent(url)).toContain("sourcecountry:IN");
  });

  it("treats an empty GDELT body as no results", async () => {
    fetchExternal.mockResolvedValue({ data: "", cached: false, fetchedAt: "x" });
    expect((await searchGdelt({ query: "Pune", topic: "t" })).articles).toEqual([]);
  });

  it("sends the NewsAPI key in a header, never the URL", async () => {
    fetchExternal.mockResolvedValue({ data: newsApiBody, cached: false, fetchedAt: "x" });
    const { articles } = await searchNewsApi({ query: "Pune", topic: "t" });
    expect(articles).toHaveLength(2);
    const [url, opts] = fetchExternal.mock.calls[0];
    expect(url).not.toContain("test-key");
    expect(opts.headers["X-Api-Key"]).toBe("test-key");
    expect(opts.cacheTtlMs).toBeGreaterThanOrEqual(3_600_000);
  });
});

describe("dedupe", () => {
  it("canonicalises URLs", () => {
    expect(canonicalUrl("https://www.Example.com/a/?x=1#f")).toBe("https://example.com/a");
  });
  it("removes repeats across providers and sorts newest first", async () => {
    fetchExternal.mockImplementation(async (url: string) => url.includes("gdeltproject")
      ? { data: gdeltBody, cached: false, fetchedAt: "x" } : { data: newsApiBody, cached: false, fetchedAt: "x" });
    const r = await searchNews({ query: "Pune", topic: "t", source: "all" });
    expect(r.articles).toHaveLength(3);
    expect(r.duplicatesRemoved).toBe(1);
    expect(r.articles.map((a) => a.publishedAt)).toEqual(["2026-01-07T00:00:00Z", "2026-01-06T00:00:00Z", "2026-01-05T10:15:00Z"]);
  });
  it("drops near-identical titles on different URLs", () => {
    const base = { source: "", sourceDomain: "", retrievedAt: "", language: null, provider: "gdelt" as const, live: true as const, topic: "t", id: "", publishedAt: null };
    const r = dedupe([{ ...base, title: "Builder fined in Pune - Times", url: "https://a.com/1" }, { ...base, title: "Builder fined in Pune", url: "https://b.com/2" }]);
    expect(r.removed).toBe(1);
  });
});

describe("failures", () => {
  it("reports missing key without a network call and keeps the other provider", async () => {
    delete process.env.NEWS_API_KEY;
    fetchExternal.mockResolvedValue({ data: gdeltBody, cached: false, fetchedAt: "x" });
    const r = await searchNews({ query: "Pune", topic: "t", source: "all" });
    expect(r.providers.newsapi).toMatchObject({ ok: false });
    expect(r.providers.newsapi!.error).toMatch(/NOT_CONFIGURED/);
    expect(r.providers.gdelt!.ok).toBe(true);
    expect(fetchExternal).toHaveBeenCalledTimes(1);
  });
  it("surfaces 429 and 503 as errors", async () => {
    fetchExternal.mockRejectedValueOnce(new MockExternalError("gdelt", "RATE_LIMITED", "gdelt answered HTTP 429.", 429));
    fetchExternal.mockRejectedValueOnce(new MockExternalError("newsapi", "HTTP", "newsapi answered HTTP 503.", 503));
    const r = await searchNews({ query: "Pune", topic: "t", source: "all" });
    expect(r.allFailed).toBe(true);
    expect(JSON.stringify(r.providers)).toMatch(/RATE_LIMITED/);
    expect(JSON.stringify(r.providers)).toMatch(/503/);
  });
  it("returns an empty list, not an error, for no results", async () => {
    fetchExternal.mockResolvedValue({ data: "", cached: false, fetchedAt: "x" });
    const r = await searchNews({ query: "Pune", topic: "t", source: "gdelt" });
    expect(r.allFailed).toBe(false);
    expect(r.articles).toEqual([]);
  });
  it("respects ENABLE_GDELT=false", async () => {
    process.env.ENABLE_GDELT = "false";
    const r = await searchNews({ query: "Pune", topic: "t", source: "gdelt" });
    expect(r.allFailed).toBe(true);
    expect(fetchExternal).not.toHaveBeenCalled();
  });
});

describe("checks", () => {
  const get = (id: string) => checks.find((c) => c.id === id)!;
  it("newsapi without a key is NOT_CONFIGURED with a sign-up link and makes no request", async () => {
    delete process.env.NEWS_API_KEY;
    const r = await get("newsapi").check({ live: true });
    expect(r.state).toBe("NOT_CONFIGURED");
    expect(r.signupUrl).toBe("https://newsapi.org/register");
    expect(fetchExternal).not.toHaveBeenCalled();
  });
  it("an invalid key (401) is ERROR", async () => {
    fetchExternal.mockRejectedValue(new MockExternalError("newsapi", "AUTH", "newsapi rejected the credentials (HTTP 401).", 401));
    const r = await get("newsapi").check({ live: true });
    expect(r.state).toBe("ERROR");
    expect(r.lastError).toMatch(/401/);
    expect(JSON.stringify(r)).not.toContain("test-key");
  });
  it("static checks never call the network and need a real run for CONNECTED", async () => {
    findFirst.mockResolvedValue(null);
    expect((await get("gdelt").check({ live: false })).state).toBe("NOT_CONFIGURED");
    findFirst.mockResolvedValue({ ok: true });
    expect((await get("gdelt").check({ live: false })).state).toBe("CONNECTED");
    expect(fetchExternal).not.toHaveBeenCalled();
  });
  it("a live GDELT ping that works is CONNECTED", async () => {
    fetchExternal.mockResolvedValue({ data: "", cached: false, fetchedAt: "x" });
    expect((await get("gdelt").check({ live: true })).state).toBe("CONNECTED");
  });
});

describe("property queries", () => {
  it("uses locality, project and developer, never owner names", () => {
    const { query, terms } = propertyTerms({ line1: "Plot 12, Baner", line2: null, city: "Pune" }, JSON.stringify({ project: "Sky Heights", developer: "Acme Builders", ownerName: "Ramesh Patil" }));
    expect(terms).toMatchObject({ locality: ["Baner"], project: "Sky Heights", developer: "Acme Builders" });
    expect(query).toContain("Baner");
    expect(query).not.toMatch(/Ramesh|Patil/);
  });
  it("builds topic queries anchored on Pune", () => {
    expect(buildQuery({ topic: "property-fraud" }).query).toMatch(/^Pune AND \(/);
  });
});
