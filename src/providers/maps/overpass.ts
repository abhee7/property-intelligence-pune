import "server-only";
import { fetchExternal, ExternalError } from "@/lib/external/http";
import { osmEnabled } from "./nominatim";

export const OVERPASS_ATTRIBUTION = "Data © OpenStreetMap contributors (ODbL 1.0), via the Overpass API.";
const BASE = "https://overpass-api.de/api/interpreter";
const RADIUS_M = 1000;
const PER_KIND = 5;

export type NearbyKind = "school" | "hospital" | "transit";
export interface NearbyPlace { kind: NearbyKind; name: string; distanceM: number; lat: number; lon: number }

const kindOf = (t: Record<string, string>): NearbyKind | null => {
  if (t.amenity === "school") return "school";
  if (["hospital", "clinic"].includes(t.amenity)) return "hospital";
  if (t.highway === "bus_stop" || t.railway === "station" || t.public_transport === "station") return "transit";
  return null;
};

export function distanceM(lat1: number, lon1: number, lat2: number, lon2: number) {
  const r = (d: number) => (d * Math.PI) / 180;
  const a = Math.sin(r(lat2 - lat1) / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lon2 - lon1) / 2) ** 2;
  return Math.round(12_742_000 * Math.asin(Math.sqrt(a)));
}

export function summariseNearby(elements: any[], lat: number, lon: number): NearbyPlace[] {
  const out: NearbyPlace[] = [];
  for (const e of elements ?? []) {
    const kind = kindOf(e.tags ?? {});
    const plat = e.lat ?? e.center?.lat, plon = e.lon ?? e.center?.lon;
    if (!kind || plat == null || plon == null) continue;
    out.push({ kind, name: e.tags?.name || e.tags?.["name:en"] || (kind === "transit" ? "Unnamed stop" : "Unnamed"), distanceM: distanceM(lat, lon, plat, plon), lat: plat, lon: plon });
  }
  out.sort((a, b) => a.distanceM - b.distanceM);
  const seen: Record<string, number> = {};
  return out.filter((p) => (seen[p.kind] = (seen[p.kind] ?? 0) + 1) <= PER_KIND);
}

/** One property, on click only. Cached for 14 days by coordinates rounded to ~11 m. */
export async function nearbyPlaces(lat: number, lon: number) {
  if (!osmEnabled()) throw new ExternalError("overpass", "AUTH", "OpenStreetMap lookups are switched off (ENABLE_OSM=false).");
  const a = `(around:${RADIUS_M},${lat.toFixed(5)},${lon.toFixed(5)})`;
  // exact-match filters: regex filters made the public server take ~50 s
  const q = `[out:json][timeout:25];(nwr[amenity=school]${a};nwr[amenity=hospital]${a};nwr[amenity=clinic]${a};node[highway=bus_stop]${a};nwr[railway=station]${a};);out center 120;`;
  const { data, cached, fetchedAt } = await fetchExternal<{ elements: any[] }>(`${BASE}?data=${encodeURIComponent(q)}`, {
    provider: "overpass",
    headers: { "User-Agent": process.env.NOMINATIM_USER_AGENT?.trim() || "PropIntel academic prototype" },
    timeoutMs: 30_000,
    minIntervalMs: 2000,
    cacheTtlMs: 14 * 24 * 3600 * 1000,
    cacheKey: `${lat.toFixed(4)},${lon.toFixed(4)},${RADIUS_M}`,
    count: (d) => d?.elements?.length ?? 0,
  });
  return { places: summariseNearby(data?.elements ?? [], lat, lon), radiusM: RADIUS_M, attribution: OVERPASS_ATTRIBUTION, source: "overpass", retrievedAt: fetchedAt, cached, live: true as const };
}
