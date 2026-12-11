import { ExternalError } from "@/lib/external/http";
import { searchGdelt } from "./gdelt";
import { NotConfiguredError, searchNewsApi } from "./newsapi";
import { dedupe, type NewsArticle, type NewsProviderId } from "./normalize";
import { flagOff } from "./run";

export type NewsSource = NewsProviderId | "all";
export interface ProviderOutcome { ok: boolean; count: number; cached?: boolean; error?: string }

/** Runs the chosen providers; one failing does not hide the other's results. */
export async function searchNews(opts: { query: string; topic: string; from?: string; to?: string; source: NewsSource }) {
  const wanted: NewsProviderId[] = opts.source === "all" ? ["gdelt", "newsapi"] : [opts.source];
  const providers: Partial<Record<NewsProviderId, ProviderOutcome>> = {};
  const all: NewsArticle[] = [];

  await Promise.all(
    wanted.map(async (id) => {
      try {
        if (flagOff(id === "gdelt" ? "ENABLE_GDELT" : "ENABLE_NEWSAPI")) throw new NotConfiguredError(`${id} is switched off by its ENABLE_ flag.`);
        const r = await (id === "gdelt" ? searchGdelt : searchNewsApi)(opts);
        all.push(...r.articles);
        providers[id] = { ok: true, count: r.articles.length, cached: r.cached };
      } catch (e: any) {
        const code = e instanceof ExternalError ? e.code : e instanceof NotConfiguredError ? "NOT_CONFIGURED" : "ERROR";
        const text = code === "RATE_LIMITED" ? `${id} is rate limiting, try again shortly.` : String(e?.message || e).slice(0, 160);
        providers[id] = { ok: false, count: 0, error: `${code}: ${text}` };
      }
    }),
  );

  const { articles, removed } = dedupe(all);
  return {
    articles,
    duplicatesRemoved: removed,
    providers,
    allFailed: wanted.every((id) => !providers[id]?.ok),
    retrievedAt: new Date().toISOString(),
    live: true as const,
  };
}
