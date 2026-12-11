// GDELT DOC 2.0 article search. No key. The service has no published limit, but it answers
// "limit requests to one every 5 seconds" when hit faster, so calls are spaced 5.1 s apart.
// Throttling shows as HTTP 429 with a plain-text body. Query errors are also plain text, even with format=json.
// sourcecountry: and sourcelang: belong inside the query text. Max 250 records, about 3 months of history.
// Zero results come back as an empty body, not JSON. Dates use YYYYMMDDHHMMSS; seendate is YYYYMMDDTHHMMSSZ.
import { fetchExternal } from "@/lib/external/http";
import { makeArticle, type NewsArticle } from "./normalize";

const BASE = "https://api.gdeltproject.org/api/v2/doc/doc";
export const GDELT_TTL_MS = 30 * 60_000;
const LANG: Record<string, string> = { english: "en", hindi: "hi", marathi: "mr" };

const stamp = (d: string, end: boolean) => d.replace(/-/g, "") + (end ? "235959" : "000000");

export function parseGdelt(raw: unknown): any[] {
  if (typeof raw !== "string") return Array.isArray((raw as any)?.articles) ? (raw as any).articles : [];
  if (!raw.trim()) return [];
  try {
    const j = JSON.parse(raw);
    return Array.isArray(j?.articles) ? j.articles : [];
  } catch {
    throw new Error(raw.trim().slice(0, 120)); // GDELT sends plain-text errors (query too short, rate limit)
  }
}

const seen = (s?: string) => {
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(s ?? "");
  return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}Z` : null;
};

export async function searchGdelt(opts: { query: string; topic: string; from?: string; to?: string; max?: number }) {
  const p = new URLSearchParams({
    // GDELT joins terms with a space; "AND" and lone parentheses are query errors
    query: `${opts.query.replace(/ AND /g, " ")} sourcecountry:IN sourcelang:english`,
    mode: "artlist",
    format: "json",
    maxrecords: String(opts.max ?? 50),
    sort: "datedesc",
  });
  if (opts.from) p.set("startdatetime", stamp(opts.from, false));
  if (opts.to) p.set("enddatetime", stamp(opts.to, true));
  if (!opts.from && !opts.to) p.set("timespan", "30d");

  const { data, cached, fetchedAt } = await fetchExternal<string>(`${BASE}?${p}`, {
    provider: "gdelt",
    parse: "text",
    minIntervalMs: 5100,
    timeoutMs: 40_000, // the TLS handshake alone can take ~10 s from some networks
    connectTimeoutMs: 30_000,
    retries: 1, // GDELT sends no Retry-After; more retries only deepen the throttling
    cacheTtlMs: GDELT_TTL_MS,
    count: (d) => parseGdelt(d).length,
  });
  const articles: NewsArticle[] = parseGdelt(data)
    .filter((a) => a?.url && a?.title)
    .map((a) =>
      makeArticle({
        title: String(a.title).trim(),
        url: a.url,
        source: a.domain || "",
        sourceDomain: a.domain || undefined,
        publishedAt: seen(a.seendate),
        retrievedAt: fetchedAt,
        language: LANG[String(a.language).toLowerCase()] ?? (a.language ? String(a.language).toLowerCase() : null),
        provider: "gdelt",
        topic: opts.topic,
      }),
    );
  return { articles, cached };
}

export async function pingGdelt() {
  const p = new URLSearchParams({ query: "Pune sourcecountry:IN", mode: "artlist", format: "json", maxrecords: "1", timespan: "1d" });
  await fetchExternal<string>(`${BASE}?${p}`, { provider: "gdelt", parse: "text", minIntervalMs: 5100, retries: 0, timeoutMs: 40_000, connectTimeoutMs: 30_000, count: (d) => parseGdelt(d).length });
}
