"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth/auth-provider";
import {
  Newspaper,
  Search,
  ExternalLink,
  Loader2,
  TrendingUp,
  TrendingDown,
  Minus,
  Building2,
  Calendar,
} from "lucide-react";
import { CHART_STATUS } from "@/lib/chart-theme";
import { ErrorNote } from "@/components/intel/panels";

function DemoNews() {
  const { getAccessToken } = useAuth();
  const [mentions, setMentions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [search, setSearch] = useState("");
  const [sentimentFilter, setSentimentFilter] = useState("ALL");

  useEffect(() => {
    async function fetchNews() {
      try {
        const token = getAccessToken();
        const res = await fetch("/api/news-intelligence", {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        const data = await res.json();
        if (data.success) setMentions(data.data?.mentions ?? []);
        else setLoadError(data.error || "Couldn't load news mentions");
      } catch (err) {
        console.error("Fetch news error:", err);
        setLoadError("Couldn't load news mentions");
      } finally {
        setLoading(false);
      }
    }

    fetchNews();
  }, [getAccessToken]);

  const filteredMentions = mentions.filter((m) => {
    if (search && !m.article?.headline?.toLowerCase().includes(search.toLowerCase()) && !m.property?.title?.toLowerCase().includes(search.toLowerCase())) {
      return false;
    }
    if (sentimentFilter !== "ALL" && m.sentiment !== sentimentFilter) {
      return false;
    }
    return true;
  });

  // Sentiment -> platinum-glass status color mapping. POSITIVE/NEGATIVE map onto
  // the chart-theme's good/critical severity hues (positive news reads as a
  // "good" signal, risk-alert news reads as "critical"); NEUTRAL stays an
  // unaccented platinum tone rather than borrowing warning/serious, since
  // neutral coverage is not itself a caution signal.
  const sentimentStyles: Record<string, { bg: string; text: string; border: string; icon: React.ReactNode }> = {
    POSITIVE: {
      bg: `${CHART_STATUS.good}1f`,
      text: CHART_STATUS.good,
      border: `${CHART_STATUS.good}40`,
      icon: <TrendingUp className="w-3 h-3" />,
    },
    NEGATIVE: {
      bg: `${CHART_STATUS.critical}1f`,
      text: CHART_STATUS.critical,
      border: `${CHART_STATUS.critical}40`,
      icon: <TrendingDown className="w-3 h-3" />,
    },
    NEUTRAL: {
      bg: "rgba(244,246,250,0.06)",
      text: "rgba(244,246,250,0.5)",
      border: "rgba(244,246,250,0.14)",
      icon: <Minus className="w-3 h-3" />,
    },
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-3 text-xs text-sky-300">
        Demo data: these articles are generated sample text for the prototype. They are not real news, and the sources
        listed were not read.
      </div>

      {/* Filter Bar */}
      <div className="pi-card p-4 flex flex-col sm:flex-row items-center gap-3">
        <div className="pi-input relative flex-1 w-full flex items-center rounded-xl">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-platinum/35 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search headline or property mentioned..."
            className="w-full pl-10 pr-4 py-2.5 text-xs bg-transparent text-platinum placeholder-platinum/30 focus:outline-none"
          />
        </div>

        <div className="pi-input w-full sm:w-52 rounded-xl">
          <select
            value={sentimentFilter}
            onChange={(e) => setSentimentFilter(e.target.value)}
            className="w-full px-3.5 py-2.5 text-xs bg-transparent text-platinum focus:outline-none rounded-xl"
          >
            <option className="bg-[#14151B] text-platinum" value="ALL">All Sentiments</option>
            <option className="bg-[#14151B] text-platinum" value="POSITIVE">Positive News</option>
            <option className="bg-[#14151B] text-platinum" value="NEGATIVE">Negative News / Risk Alert</option>
            <option className="bg-[#14151B] text-platinum" value="NEUTRAL">Neutral / Informational</option>
          </select>
        </div>
      </div>

      {/* News Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {(loading || loadError || filteredMentions.length === 0) && (
          <div className="pi-card p-8 text-center text-sm text-platinum/45">
            {loading ? "Loading…" : loadError || "No news mentions match."}
          </div>
        )}
        {filteredMentions.map((m) => {
          const sentiment = sentimentStyles[m.sentiment] || sentimentStyles.NEUTRAL;
          return (
            <div
              key={m.id}
              className="pi-card pi-card-interactive p-6 space-y-4 flex flex-col justify-between"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-white/[0.08] text-platinum/70 border border-white/[0.14]">
                    {m.article?.source?.name || "News Source"}
                  </span>
                  <span
                    className="pi-pill uppercase text-[10px] px-2.5 py-0.5"
                    style={{ background: sentiment.bg, color: sentiment.text, borderColor: sentiment.border }}
                  >
                    {sentiment.icon}
                    {m.sentiment}
                  </span>
                </div>

                <div>
                  <h3 className="font-sora font-bold text-sm text-platinum line-clamp-2">
                    {m.article?.headline}
                  </h3>
                  <p className="text-[11px] text-platinum/40 mt-1 flex items-center gap-1 font-mono">
                    <Calendar className="w-3 h-3" />
                    Published: {m.article?.publishedAt?.split("T")[0]}
                  </p>
                </div>

                <div className="pi-surface p-3 text-xs text-platinum/60 leading-relaxed italic">
                  &ldquo;{m.matchedExcerpt}&rdquo;
                </div>

                <div className="pt-2 border-t border-white/[0.08] flex items-center justify-between text-xs">
                  <span className="text-platinum/40 font-medium">Relevance:</span>
                  <span className="font-mono font-bold text-platinum">
                    {(m.relevanceScore * 100).toFixed(0)}% Match
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t border-white/[0.08] flex items-center justify-between">
                <Link
                  href={`/properties/${m.property?.id || "prop-001"}`}
                  className="font-bold text-xs text-platinum/80 hover:text-platinum hover:underline underline-offset-2 flex items-center gap-1 transition-colors"
                >
                  <Building2 className="w-3.5 h-3.5" />
                  {m.property?.title}
                </Link>
                <span className="text-[10px] text-platinum/40 text-right">Sample, not a real article</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const TOPICS = [
  ["real-estate", "Real estate"],
  ["property-dispute", "Property dispute"],
  ["land-acquisition", "Land acquisition"],
  ["developer", "Developer / builder"],
  ["property-fraud", "Property fraud"],
] as const;

interface LiveArticle {
  id: string; title: string; url: string; source: string; sourceDomain: string;
  publishedAt: string | null; retrievedAt: string; provider: "gdelt" | "newsapi";
}
interface LiveResult {
  articles: LiveArticle[]; duplicatesRemoved: number; query: string; retrievedAt: string;
  providers: Record<string, { ok: boolean; count: number; cached?: boolean; error?: string }>;
}

const PROVIDER_BADGE = {
  gdelt: "bg-emerald-500/12 text-emerald-300 border-emerald-500/30",
  newsapi: "bg-sky-500/12 text-sky-300 border-sky-500/30",
};
const stamp = (iso: string | null) => (iso ? new Date(iso).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "Date not given");

function LiveNews() {
  const { getAccessToken } = useAuth();
  const [topic, setTopic] = useState<string>("real-estate");
  const [q, setQ] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [source, setSource] = useState("all");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<LiveResult | null>(null);

  const latest = React.useRef(0);
  const run = React.useCallback(async (t: string) => {
    const mine = ++latest.current; // an older, slower response must not overwrite a newer one
    setLoading(true);
    setError("");
    try {
      const sp = new URLSearchParams({ topic: t, source });
      if (q.trim()) sp.set("q", q.trim());
      if (from) sp.set("from", from);
      if (to) sp.set("to", to);
      const token = getAccessToken();
      const res = await fetch(`/api/news/search?${sp}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
      const json = await res.json();
      if (mine !== latest.current) return;
      if (json.success) setResult(json.data);
      else { setResult(null); setError(json.error || "Live news search failed."); }
    } catch (e: any) {
      if (mine !== latest.current) return;
      setResult(null);
      setError(e?.message || "Network error.");
    } finally {
      if (mine === latest.current) setLoading(false);
    }
  }, [q, from, to, source, getAccessToken]);

  useEffect(() => {
    run("real-estate"); // first load only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const field = "pi-input rounded-xl px-3.5 py-2.5 text-xs bg-transparent text-platinum focus:outline-none";
  return (
    <div className="space-y-5">
      <div className="pi-card p-4 space-y-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Topic">
          {TOPICS.map(([id, label]) => (
            <button
              key={id}
              onClick={() => { setTopic(id); run(id); }}
              aria-pressed={topic === id}
              className={`pi-pill text-xs px-3 py-1.5 transition-colors ${topic === id ? "bg-white/[0.14] text-platinum border-white/30" : "text-platinum/60 hover:text-platinum"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); run(q.trim() ? "custom" : topic); }} className="flex flex-col lg:flex-row gap-3">
          <div className="pi-input relative flex-1 flex items-center rounded-xl">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-platinum/35 pointer-events-none" />
            <input value={q} onChange={(e) => setQ(e.target.value)} maxLength={100} aria-label="Search words"
              placeholder="Extra words, e.g. a locality or project (Pune is always included)"
              className="w-full pl-10 pr-4 py-2.5 text-xs bg-transparent text-platinum placeholder-platinum/30 focus:outline-none" />
          </div>
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" className={field} />
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" className={field} />
          <select value={source} onChange={(e) => setSource(e.target.value)} aria-label="Source" className={field}>
            <option className="bg-[#14151B]" value="all">All sources</option>
            <option className="bg-[#14151B]" value="gdelt">GDELT only</option>
            <option className="bg-[#14151B]" value="newsapi">NewsAPI only</option>
          </select>
          <button type="submit" disabled={loading} className="pi-btn-ghost px-5 py-2.5 rounded-xl text-xs font-bold text-platinum disabled:opacity-50">
            Search
          </button>
        </form>
        <p className="text-[11px] text-platinum/45 leading-relaxed">
          GDELT is free and has no key. NewsAPI is on the free Developer plan: 100 requests a day, articles arrive 24 hours late and cover one month,
          so results are cached for an hour. Searches use place and topic words only, never people&apos;s names.
        </p>
      </div>

      {error && <ErrorNote text={error} />}
      {loading && (
        <div className="pi-surface p-6 text-xs text-platinum/50 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" /> Searching live news…
        </div>
      )}

      {result && !loading && (
        <>
          <div className="text-[11px] text-platinum/50 flex flex-wrap gap-x-5 gap-y-1">
            {Object.entries(result.providers).map(([id, p]) => (
              <span key={id} className={p.ok ? "" : "text-rose-300"}>
                {id}: {p.ok ? `${p.count} articles${p.cached ? " (cached)" : ""}` : p.error}
              </span>
            ))}
            <span>{result.duplicatesRemoved} duplicates removed</span>
            <span>Retrieved {stamp(result.retrievedAt)}</span>
          </div>
          {result.articles.length === 0 ? (
            <div className="pi-card p-8 text-center text-sm text-platinum/45">No articles found for this search. Try a wider date range or another topic.</div>
          ) : (
            <ul className="pi-card divide-y divide-white/[0.06]">
              {result.articles.map((a) => (
                <li key={a.id} className="p-4 flex flex-col sm:flex-row sm:items-start gap-3 justify-between">
                  <div className="min-w-0 space-y-1">
                    <a href={a.url} target="_blank" rel="noopener noreferrer"
                      className="font-sora font-bold text-sm text-platinum hover:underline underline-offset-2 inline-flex items-start gap-1.5">
                      {a.title} <ExternalLink className="w-3.5 h-3.5 mt-0.5 flex-shrink-0 text-platinum/40" />
                    </a>
                    <p className="text-[11px] text-platinum/45">
                      {a.source || a.sourceDomain} · published {stamp(a.publishedAt)} · retrieved {stamp(a.retrievedAt)}
                    </p>
                  </div>
                  <span className={`pi-pill text-[10px] px-2.5 py-0.5 uppercase tracking-wide self-start flex-shrink-0 ${PROVIDER_BADGE[a.provider]}`}>
                    {a.provider === "gdelt" ? "GDELT" : "NewsAPI"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

export default function NewsIntelligencePage() {
  const [tab, setTab] = useState<"live" | "demo">("live");
  const tabCls = (on: boolean) =>
    `px-4 py-2 text-xs font-bold rounded-xl transition-colors ${on ? "bg-white/[0.12] text-platinum" : "text-platinum/55 hover:text-platinum"}`;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-sora text-2xl font-extrabold text-platinum tracking-tight flex items-center gap-2">
          <Newspaper className="w-6 h-6 text-platinum/70" />
          Media &amp; News Intelligence Tracker
        </h1>
        <p className="text-xs text-platinum/45 mt-1">Live Pune property news from public sources, plus the generated sample articles.</p>
      </div>
      <div className="flex gap-1" role="tablist">
        <button role="tab" aria-selected={tab === "live"} onClick={() => setTab("live")} className={tabCls(tab === "live")}>Live news</button>
        <button role="tab" aria-selected={tab === "demo"} onClick={() => setTab("demo")} className={tabCls(tab === "demo")}>Demo data (generated sample articles)</button>
      </div>
      {tab === "live" ? <LiveNews /> : <DemoNews />}
    </div>
  );
}
