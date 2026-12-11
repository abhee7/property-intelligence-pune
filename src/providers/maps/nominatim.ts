import "server-only";
import { fetchExternal, ExternalError } from "@/lib/external/http";

export const NOMINATIM_ATTRIBUTION = "Data © OpenStreetMap contributors (ODbL 1.0), geocoded with Nominatim. https://www.openstreetmap.org/copyright";
const BASE = "https://nominatim.openstreetmap.org/search";
const CACHE_TTL_MS = 30 * 24 * 3600 * 1000;
// left, top, right, bottom around Pune; a preference only (bounded=0), never a filter
const PUNE_VIEWBOX = "73.6,18.75,74.1,18.3";

export interface GeocodeInput {
  line1?: string | null;
  locality?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
}

export interface GeocodeResult {
  displayName: string;
  lat: number;
  lon: number;
  osmType: string | null;
  osmId: number | null;
  importance: number | null;
  /** "address" when OSM matched a building/street level object, "locality" when only the area was found */
  precision: "address" | "locality";
  query: string;
  attribution: string;
  source: "nominatim";
  sourceUrl: string;
  retrievedAt: string;
  cached: boolean;
  live: true;
}

const clean = (s?: string | null) => (s ?? "").replace(/\s+/g, " ").trim();
/** OSM has no survey numbers; "Survey No. 233/10, Gaonkhadi" would only add noise. */
const stripSurvey = (s: string) => s.replace(/\b(survey|gat|gut|s\.?)\s*(no\.?|number)?\s*[\d/.-]+,?\s*/i, "").trim();

/** Query candidates, most specific first. Built only from place fields, never from owner or occupant names. */
export function buildQueries(i: GeocodeInput): string[] {
  const locality = clean(i.locality);
  const place = [clean(i.city), clean(i.state)].filter(Boolean);
  let line1 = stripSurvey(clean(i.line1));
  if (line1.toLowerCase() === locality.toLowerCase()) line1 = "";
  const parts = (...xs: string[]) => xs.filter(Boolean).join(", ");
  const specific = parts(line1, locality, ...place) + (clean(i.postalCode) ? ` ${clean(i.postalCode)}` : "");
  const coarse = parts(locality || line1, ...place);
  return [...new Set([specific, coarse].filter((q) => q.length > 2))];
}

export const normaliseQuery = (q: string) => q.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

export function nominatimUrl(query: string, nearPune: boolean): string {
  const p = new URLSearchParams({ q: query, format: "jsonv2", countrycodes: "in", limit: "1" });
  if (nearPune) p.set("viewbox", PUNE_VIEWBOX);
  const email = process.env.NOMINATIM_EMAIL?.trim();
  if (email) p.set("email", email);
  return `${BASE}?${p}`;
}

export const nominatimHeaders = () => ({ "User-Agent": process.env.NOMINATIM_USER_AGENT?.trim() || "PropIntel academic prototype" });

export const osmEnabled = () => process.env.ENABLE_OSM?.trim().toLowerCase() !== "false";

async function lookup(query: string, nearPune: boolean) {
  const { data, cached, fetchedAt } = await fetchExternal<any[]>(nominatimUrl(query, nearPune), {
    provider: "nominatim",
    headers: nominatimHeaders(),
    minIntervalMs: 1100,
    cacheTtlMs: CACHE_TTL_MS,
    cacheKey: `${normaliseQuery(query)}|${nearPune ? "pune" : "in"}`,
    count: (d) => (Array.isArray(d) ? d.length : 0),
  });
  return { hit: Array.isArray(data) ? data[0] : undefined, cached, fetchedAt };
}

/**
 * Geocodes one place. Call it only when a person asks; at most two requests (specific, then coarse).
 * Returns null when OSM has nothing for either query. Throws ExternalError (e.g. RATE_LIMITED).
 */
export async function geocode(input: GeocodeInput): Promise<GeocodeResult | null> {
  if (!osmEnabled()) throw new ExternalError("nominatim", "AUTH", "OpenStreetMap lookups are switched off (ENABLE_OSM=false).");
  const nearPune = /pune/i.test(`${input.city ?? ""} ${input.locality ?? ""}`);
  for (const query of buildQueries(input)) {
    const { hit, cached, fetchedAt } = await lookup(query, nearPune);
    const lat = Number(hit?.lat), lon = Number(hit?.lon);
    if (!hit || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const coarseClass = hit.category === "boundary" || ["suburb", "city", "town", "village", "neighbourhood", "quarter", "hamlet", "administrative"].includes(hit.type);
    return {
      displayName: String(hit.display_name ?? query),
      lat, lon,
      osmType: hit.osm_type ?? null,
      osmId: hit.osm_id != null ? Number(hit.osm_id) : null,
      importance: hit.importance != null ? Number(hit.importance) : null,
      precision: coarseClass ? "locality" : "address",
      query,
      attribution: NOMINATIM_ATTRIBUTION,
      source: "nominatim",
      sourceUrl: hit.osm_type && hit.osm_id ? `https://www.openstreetmap.org/${hit.osm_type}/${hit.osm_id}` : "https://www.openstreetmap.org/",
      retrievedAt: fetchedAt,
      cached,
      live: true,
    };
  }
  return null;
}
