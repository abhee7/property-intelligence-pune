import { CITY, orGroup, TOPICS } from "./normalize";

const PLOT_PREFIX = /^(plot|survey|s\.?\s*no|gat|flat|fl\.?|pl\.?)\b/i;

/** Search terms for a property: locality, project and developer only. Owner and occupant names are never used. */
export function propertyTerms(address: { line1?: string | null; line2?: string | null; city?: string | null }, metadata: unknown) {
  let meta: any = {};
  try { meta = typeof metadata === "string" ? JSON.parse(metadata) : metadata ?? {}; } catch { /* ignore */ }
  const line1 = (address.line1 ?? "").split(",").map((s) => s.trim()).filter((s) => s && !PLOT_PREFIX.test(s)).pop();
  const pick = (...keys: string[]) => keys.map((k) => (typeof meta?.[k] === "string" ? meta[k].trim() : "")).find(Boolean);
  const places = [address.line2?.trim(), line1].filter((s): s is string => !!s);
  const project = pick("project", "projectName", "society");
  const developer = pick("developer", "builder");
  const entities = [...new Set([...places, project, developer].filter((s): s is string => !!s))].slice(0, 4);
  const city = address.city?.trim() || CITY;
  const topics = orGroup(TOPICS["real-estate"].terms.concat("land", "builder"));
  const query = `${orGroup(entities.length ? entities : [city])} AND ${city} AND ${topics}`;
  return { query, terms: { locality: places, project: project ?? null, developer: developer ?? null, city } };
}
