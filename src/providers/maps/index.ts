import "server-only";
import type { ProviderCheck, ProviderCheckResult } from "@/lib/providers/health";
import { recordProviderRun } from "@/lib/providers/health";
import { fetchExternal } from "@/lib/external/http";
import { geocode, osmEnabled, nominatimHeaders } from "./nominatim";

const FREE = "Free, no key (usage policy applies)";

const base = (id: string, name: string, docsUrl: string, notes: string): ProviderCheckResult => ({
  id, name, category: "maps", state: osmEnabled() ? "CONNECTED" : "NOT_CONFIGURED", enabled: osmEnabled(),
  configured: true, lastError: null, docsUrl, costNote: FREE, notes,
});

async function live(r: ProviderCheckResult, probe: () => Promise<void>): Promise<ProviderCheckResult> {
  if (!r.enabled) return r;
  try {
    await probe();
    return r;
  } catch (e: any) {
    return { ...r, state: "ERROR", lastError: String(e?.message || e).slice(0, 200) };
  }
}

export const checks: ProviderCheck[] = [
  {
    id: "nominatim",
    async check({ live: run }) {
      const r = base("nominatim", "OpenStreetMap Nominatim (geocoding)", "https://operations.osmfoundation.org/policies/nominatim/",
        "One property at a time, on request only: about 1 request a second at most, results cached 30 days, no autocomplete and no bulk lookups.");
      return run ? live(r, async () => { await geocode({ locality: "Pune", state: "Maharashtra" }); }) : r;
    },
  },
  {
    id: "osm-tiles",
    async check({ live: run }) {
      const r = base("osm-tiles", "OpenStreetMap map tiles", "https://operations.osmfoundation.org/policies/tiles/",
        "Standard tiles are loaded by the browser as the map is viewed, with attribution. No prefetching or bulk download.");
      if (!run) return r;
      return live(r, async () => {
        const started = Date.now();
        const res = await fetch("https://tile.openstreetmap.org/0/0/0.png", { method: "HEAD", headers: nominatimHeaders(), signal: AbortSignal.timeout(8000) });
        await recordProviderRun({ provider: "osm-tiles", ok: res.ok, error: res.ok ? undefined : `HTTP ${res.status}`, durationMs: Date.now() - started, records: res.ok ? 1 : 0 });
        if (!res.ok) throw new Error(`Tile server answered HTTP ${res.status}.`);
      });
    },
  },
  {
    id: "overpass",
    async check({ live: run }) {
      const r = base("overpass", "Overpass API (nearby places)", "https://wiki.openstreetmap.org/wiki/Overpass_API#Public_Overpass_API_instances",
        "Schools, hospitals and transit stops within 1 km of one located property, fetched only when a person asks and cached 14 days.");
      return run ? live(r, async () => { await fetchExternal("https://overpass-api.de/api/status", { provider: "overpass", parse: "text", headers: nominatimHeaders(), cacheTtlMs: 3600_000, retries: 0 }); }) : r;
    },
  },
];
