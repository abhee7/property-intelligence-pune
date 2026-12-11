import type { ProviderCheck, ProviderCheckResult } from "@/lib/providers/health";
import { pingGdelt } from "./gdelt";
import { newsApiKey, pingNewsApi } from "./newsapi";
import { flagOff, lastRunOk } from "./run";

const msg = (e: any) => String(e?.message || e).slice(0, 200);

export const checks: ProviderCheck[] = [
  {
    id: "gdelt",
    async check({ live }): Promise<ProviderCheckResult> {
      const enabled = !flagOff("ENABLE_GDELT");
      const base = {
        id: "gdelt", name: "GDELT news search", category: "news" as const, enabled, configured: true, lastError: null,
        docsUrl: "https://blog.gdeltproject.org/gdelt-doc-2-0-api-debuts/", costNote: "Free, no key",
        notes: "Worldwide news index, filtered to Indian sources. Asks for no more than one request every 5 seconds; results are cached 30 minutes.",
      };
      if (!enabled) return { ...base, state: "UNAVAILABLE", notes: "Switched off with ENABLE_GDELT=false." };
      if (live) {
        try { await pingGdelt(); return { ...base, state: "CONNECTED" }; }
        catch (e) { return { ...base, state: "ERROR", lastError: msg(e) }; }
      }
      const ok = await lastRunOk("gdelt");
      return { ...base, state: ok === true ? "CONNECTED" : ok === false ? "ERROR" : "NOT_CONFIGURED", notes: ok === null ? "No key needed. Not tested yet: run a live check or a search." : base.notes };
    },
  },
  {
    id: "newsapi",
    async check({ live }): Promise<ProviderCheckResult> {
      const enabled = !flagOff("ENABLE_NEWSAPI");
      const configured = !!newsApiKey();
      const base = {
        id: "newsapi", name: "NewsAPI", category: "news" as const, enabled, configured, lastError: null,
        docsUrl: "https://newsapi.org/docs", signupUrl: "https://newsapi.org/register",
        costNote: "Free Developer plan: 100 requests a day",
        notes: "Free plan: articles arrive 24 hours late, one month of history, development use only. Results are cached 1 hour.",
      };
      if (!enabled) return { ...base, state: "UNAVAILABLE", notes: "Switched off with ENABLE_NEWSAPI=false." };
      if (!configured) return { ...base, state: "NOT_CONFIGURED", notes: "Set NEWS_API_KEY (free key from the sign-up page)." };
      if (live) {
        try { await pingNewsApi(); return { ...base, state: "CONNECTED" }; }
        catch (e) { return { ...base, state: "ERROR", lastError: msg(e) }; }
      }
      const ok = await lastRunOk("newsapi");
      return { ...base, state: ok === true ? "CONNECTED" : ok === false ? "ERROR" : "NOT_CONFIGURED", notes: ok === null ? "Key is set (not shown). Not tested yet: run a live check or a search." : base.notes };
    },
  },
];
