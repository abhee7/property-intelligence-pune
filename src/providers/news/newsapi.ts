// NewsAPI /v2/everything. Free Developer plan: 100 requests a day, articles delayed 24 h, one month of history,
// development use only. Results are cached 1 h so repeated page loads do not spend the daily quota.
import { fetchExternal } from "@/lib/external/http";
import { makeArticle, type NewsArticle } from "./normalize";

const BASE = "https://newsapi.org/v2/everything";
export const NEWSAPI_TTL_MS = 60 * 60_000;

export class NotConfiguredError extends Error {}

export const newsApiKey = () => process.env.NEWS_API_KEY?.trim() || "";

export async function searchNewsApi(opts: { query: string; topic: string; from?: string; to?: string; max?: number }) {
  const key = newsApiKey();
  if (!key) throw new NotConfiguredError("NEWS_API_KEY is not set.");
  const p = new URLSearchParams({ q: opts.query, language: "en", sortBy: "publishedAt", searchIn: "title,description", pageSize: String(opts.max ?? 50) });
  if (opts.from) p.set("from", opts.from);
  if (opts.to) p.set("to", opts.to);

  const { data, cached, fetchedAt } = await fetchExternal<any>(`${BASE}?${p}`, {
    provider: "newsapi",
    headers: { "X-Api-Key": key },
    cacheTtlMs: NEWSAPI_TTL_MS,
    count: (d) => (Array.isArray(d?.articles) ? d.articles.length : 0),
  });
  const rows: any[] = Array.isArray(data?.articles) ? data.articles : [];
  const articles: NewsArticle[] = rows
    .filter((a) => a?.url && a?.title && a.title !== "[Removed]")
    .map((a) =>
      makeArticle({
        title: String(a.title).trim(),
        url: a.url,
        source: a.source?.name || "",
        publishedAt: a.publishedAt ?? null,
        retrievedAt: fetchedAt,
        language: "en",
        provider: "newsapi",
        topic: opts.topic,
      }),
    );
  return { articles, cached };
}

export async function pingNewsApi() {
  const key = newsApiKey();
  if (!key) throw new NotConfiguredError("NEWS_API_KEY is not set.");
  const p = new URLSearchParams({ q: "Pune", pageSize: "1", language: "en" });
  await fetchExternal<any>(`${BASE}?${p}`, {
    provider: "newsapi", headers: { "X-Api-Key": key }, retries: 0, count: (d) => (Array.isArray(d?.articles) ? d.articles.length : 0),
  });
}
