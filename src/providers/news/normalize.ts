import { createHash } from "node:crypto";

export type NewsProviderId = "gdelt" | "newsapi";

export interface NewsArticle {
  id: string;
  title: string;
  url: string;
  source: string;
  sourceDomain: string;
  publishedAt: string | null;
  retrievedAt: string;
  language: string | null;
  provider: NewsProviderId;
  live: true;
  topic: string;
}

export const CITY = "Pune";

/** Topic presets: each is a group of terms OR'd together and AND'd with the city. */
export const TOPICS: Record<string, { label: string; terms: string[] }> = {
  "real-estate": { label: "Real estate", terms: ["real estate", "property", "housing"] },
  "property-dispute": { label: "Property dispute", terms: ["property dispute", "land dispute", "title dispute"] },
  "land-acquisition": { label: "Land acquisition", terms: ["land acquisition"] },
  developer: { label: "Developer / builder", terms: ["builder", "developer", "RERA"] },
  "property-fraud": { label: "Property fraud", terms: ["property fraud", "land fraud", "real estate fraud"] },
};

const quote = (t: string) => `"${t.replace(/"/g, "").trim()}"`;
export const orGroup = (terms: string[]) => terms.length === 1 ? (/\s/.test(terms[0]) ? quote(terms[0]) : terms[0]) : `(${terms.map((t) => (/\s/.test(t) ? quote(t) : t)).join(" OR ")})`;

/** Search text for a topic preset and/or free text. Always anchored on the city. */
export function buildQuery(opts: { q?: string; topic?: string }): { query: string; topic: string } {
  const topic = opts.topic && TOPICS[opts.topic] ? opts.topic : opts.q?.trim() ? "custom" : "real-estate";
  const parts = [CITY];
  if (opts.q?.trim()) parts.push(quote(opts.q));
  if (TOPICS[topic]) parts.push(orGroup(TOPICS[topic].terms));
  return { query: parts.join(" AND "), topic };
}

export function canonicalUrl(raw: string): string {
  try {
    const u = new URL(raw);
    u.hash = "";
    u.search = "";
    u.hostname = u.hostname.replace(/^www\./, "");
    return (u.protocol + "//" + u.host + u.pathname).replace(/\/+$/, "").toLowerCase();
  } catch {
    return raw.trim().toLowerCase();
  }
}

const titleKey = (t: string) =>
  t.toLowerCase().replace(/\s[-|–]\s[^-|–]{2,40}$/, "").replace(/[^a-z0-9ऀ-ॿ]+/g, " ").trim();

export function makeArticle(a: Omit<NewsArticle, "id" | "live" | "sourceDomain"> & { sourceDomain?: string }): NewsArticle {
  const domain = a.sourceDomain || (() => { try { return new URL(a.url).hostname.replace(/^www\./, ""); } catch { return ""; } })();
  return { ...a, sourceDomain: domain, live: true, id: createHash("sha1").update(canonicalUrl(a.url)).digest("hex").slice(0, 12) };
}

/** Removes repeats by canonical URL or near-identical title, then sorts newest first. */
export function dedupe(articles: NewsArticle[]): { articles: NewsArticle[]; removed: number } {
  const seenUrl = new Set<string>();
  const seenTitle = new Set<string>();
  const out: NewsArticle[] = [];
  for (const a of articles) {
    const u = canonicalUrl(a.url);
    const t = titleKey(a.title);
    if (seenUrl.has(u) || (t && seenTitle.has(t))) continue;
    seenUrl.add(u);
    if (t) seenTitle.add(t);
    out.push(a);
  }
  out.sort((x, y) => (y.publishedAt ?? "").localeCompare(x.publishedAt ?? ""));
  return { articles: out, removed: articles.length - out.length };
}
