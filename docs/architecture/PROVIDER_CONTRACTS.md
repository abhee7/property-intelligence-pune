# External provider contracts (phase 2: real data integration)

Every agent builds against this file. If something here is wrong, report it to the architect; do not quietly diverge.

## Ground rules

- **Budget is ₹0 a month.** A provider that charges per call is off unless the user turns it on. The existing eCourtsIndia integration bills per search, so it is gated behind `ENABLE_ECOURTS`. If that variable is unset and the key is present, the current behaviour stays as it is (searches run only when a person clicks Search).
- **Keys stay server-side.** Never log, print, return or commit a key. Never put a key in a URL that gets logged; use a header where the provider allows it.
- **No circumvention.** Do not bypass captchas, logins, terms acceptance, rate limits or paywalls, and do not scrape a site whose terms forbid it. Government portals that need a login, payment or captcha are `ACCESS_REQUEST_REQUIRED`, not something to work around.
- **No private data in public searches.** News and geocoding queries use place, locality, survey, project and developer names, never owner or occupant names. Uploaded documents are never sent to a third party.
- **Never show demo data as live.** Stored sample court cases and generated news articles are `DEMO_DATA`. Anything fetched live records its source URL and retrieval time.
- **No fabricated keys, metrics or labels.** A provider counts as `CONNECTED` only after a real call succeeded.

## Directory layout

```
src/lib/external/http.ts        fetchExternal(): timeout, retry, per-host spacing, cache   (foundation)
src/lib/providers/health.ts     ProviderHealth types, recordProviderRun(), getAllProviderHealth()   (foundation)
src/lib/providers/registry.ts   existing; keep getProviderStatus() working   (foundation)
src/providers/news/             GDELT + NewsAPI clients and checks   (news & courts agent)
src/providers/courts/           court checks; wraps the existing src/modules/court/*   (news & courts agent)
src/providers/maps/             Nominatim geocoding + OSM checks   (maps & market agent)
src/providers/property-market/  dataset-based market statistics   (maps & market agent)
src/providers/land-records/     Mahabhumi status + document-derived land facts   (land records agent)
```

Each `src/providers/<area>/index.ts` exports `checks: ProviderCheck[]`. The foundation creates these five files as stubs exporting `checks = []`, and each owning agent fills in its own. `health.ts` imports all five, so no agent needs to edit a shared file.

## Shared types (`src/lib/providers/health.ts`)

```ts
export type ProviderState =
  | "CONNECTED" | "NOT_CONFIGURED" | "ACCESS_REQUEST_REQUIRED"
  | "UNAVAILABLE" | "ERROR" | "DEMO_DATA";

export interface ProviderHealth {
  id: string;                 // "gdelt", "newsapi", "nominatim", "osm-tiles", "mahabhumi", "ecourts-official", "ecourtsindia", "njdg", "kaggle-market", ...
  name: string;
  category: "news" | "land-records" | "courts" | "maps" | "property-market";
  state: ProviderState;
  enabled: boolean;           // from the ENABLE_* flag
  configured: boolean;        // credentials or base URL present where needed
  lastSuccessAt: string | null;   // from ProviderRun
  lastErrorAt: string | null;
  lastError: string | null;       // short and readable, never containing a key
  recordsRetrieved: number;       // total from successful ProviderRun rows
  docsUrl: string;
  signupUrl?: string;
  costNote: string;               // e.g. "Free, no key" or "Billed per search (~₹0.60)"
  notes?: string;
}

export interface ProviderCheck {
  id: string;
  /**
   * `live: false` must return the static configuration view with no network call.
   * `live: true` may make one small FREE request (never a billed one).
   */
  check(opts: { live: boolean }): Promise<Omit<ProviderHealth, "lastSuccessAt" | "lastErrorAt" | "recordsRetrieved">>;
}

export async function recordProviderRun(r: { provider: string; ok: boolean; records?: number; error?: string; durationMs?: number }): Promise<void>;
export async function getAllProviderHealth(opts?: { live?: boolean }): Promise<ProviderHealth[]>;
```

## Database (foundation adds these; `prisma db push`)

```prisma
model ProviderRun {
  id         String   @id @default(cuid())
  provider   String
  ok         Boolean
  records    Int      @default(0)
  error      String?
  durationMs Int?
  createdAt  DateTime @default(now())
  @@index([provider, createdAt])
}

model ExternalCache {
  key       String   @id          // provider + normalised request
  provider  String
  value     String               // JSON
  expiresAt DateTime
  createdAt DateTime @default(now())
  @@index([provider, expiresAt])
}
```

Other agents do not edit `schema.prisma`. If you need a column, ask the architect.

## `fetchExternal` (`src/lib/external/http.ts`)

```ts
fetchExternal<T = unknown>(url: string, opts: {
  provider: string;            // used for ProviderRun, cache and spacing
  headers?: Record<string, string>;
  timeoutMs?: number;          // default 10000
  retries?: number;            // default 2, only on network errors, 429 and 5xx, with exponential backoff; honours Retry-After
  minIntervalMs?: number;      // per-provider spacing within this process (Nominatim: 1100)
  cacheTtlMs?: number;         // when set, uses ExternalCache keyed by provider + url (without secrets)
  cacheKey?: string;           // override when the URL carries a key
  parse?: "json" | "text";
  count?: (data: any) => number;  // records retrieved, stored on the ProviderRun row
}): Promise<{ data: T; cached: boolean; fetchedAt: string }>;
```

It throws `ExternalError { provider, code: "TIMEOUT" | "HTTP" | "RATE_LIMITED" | "AUTH" | "NETWORK" | "PARSE", status? }`, with a message that never contains a key. It records a ProviderRun for every real (non-cached) call.

## Environment flags (`.env.example`)

```
ENABLE_GDELT=true
ENABLE_NEWSAPI=true
NEWS_API_KEY=
ENABLE_OSM=true
NOMINATIM_USER_AGENT="PropIntel academic prototype"
NOMINATIM_EMAIL=            # optional contact, as the Nominatim policy suggests; leave empty if you prefer
ENABLE_MAHABHUMI=false
MAHABHUMI_API_KEY=
MAHABHUMI_API_BASE_URL=
ENABLE_ECOURTS=             # empty = existing behaviour; "false" turns off billed eCourtsIndia searches
ECOURTS_API_KEY=
ECOURTS_API_BASE_URL=       # existing code reads ECOURTS_API_BASE; accept both
```

## API endpoints

| Method | Path | Owner |
|---|---|---|
| GET | `/api/integrations/status` (`?live=1` runs the checks; Admin/Manager only) | foundation |
| GET | `/api/news/search?q=&topic=&from=&to=&source=gdelt\|newsapi\|all` | news & courts |
| GET | `/api/properties/:id/news/live` (query built from the property's locality, project and developer, never owner names) | news & courts |
| GET | `/api/courts/sources` (official court data sources and what each can and cannot do) | news & courts |
| GET | `/api/geo/geocode?propertyId=` (one property at a time, cached, never autocomplete) | maps & market |
| GET | `/api/market/comparables?propertyId=` and `/api/market/summary?locality=&type=` | maps & market |
| GET | `/api/properties/:id/land-records` (document-derived land facts + Mahabhumi access status) | land records |

Every response uses the existing `{ success, data, error }` envelope with `authenticate()` and tenant scoping. Every live-data payload carries `source`, `sourceUrl` where there is one, `retrievedAt` and `live: boolean`.

## Pages

| Page | Route | Owner |
|---|---|---|
| Live API Integration Status | `/integrations` | foundation |
| News Intelligence (live + demo tabs) | existing `/news-intelligence` | news & courts |
| Court Intelligence | existing `/court-cases` | news & courts |
| Land Record Intelligence | `/land-records` | land records |
| GIS Property Map | existing `/map` | maps & market |
| Property Market Analysis | `/market` | maps & market |
| ML Model Performance | existing `/ml-models` | ML |
| Property Intelligence Report | existing `/properties/[id]/report` | architect (integration) |

The architect adds the sidebar links at the end; other agents do not edit `app-sidebar.tsx`. UI work follows the `impeccable` skill without running its launcher, and matches the existing dark glass look.
