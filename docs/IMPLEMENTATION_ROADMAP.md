# Phase 2 roadmap: real external data

Based on `docs/architecture/PROVIDER_CONTRACTS.md` and the audit in `docs/PROJECT_AUDIT.md`.

Goal: replace sample data with data fetched from real sources where one is free and allowed. Where a source is not available, say so on screen. Never show sample data as live.

Status when the audit started: none of the phase-2 code existed. Untracked foundation files have since appeared in the working tree (not reviewed here), so check stage 1 against what is already there before building it (`src/lib/external`, `src/providers/*`, `/api/integrations/status`, the new tables). The tests pass (24 files, 493 tests) and `tsc` is clean, so there is a safe base to build on.

## Ground rules (from the contracts file)

- Budget is Rs 0 a month. Anything billed per call is off unless the user turns it on.
- Keys stay on the server and never reach logs, URLs or responses.
- No captcha or login bypass. Portals that need login, payment or a captcha are `ACCESS_REQUEST_REQUIRED`.
- Public searches use place, project, survey and developer names. Never owner or occupant names.
- Uploaded documents are never sent to a third party.
- A provider is `CONNECTED` only after a real call succeeded.
- Every live payload carries `source`, `sourceUrl`, `retrievedAt` and `live`.

## Stage 0: fix what is wrong today (small, before any new feature)

Why first: the new stages add search, labels and per-property routes. They would inherit these faults.

Delivers:
- Remove `mode: "insensitive"` from `court-cases`, `news-intelligence` and `management/users` routes (the audit's one Broken item).
- Add tenant checks to `properties/[id]/cases`, `/news` and `/documents`.
- Add a visible "Sample data" badge to the court-cases page, the news page, the property news and case panels, and the map (synthetic coordinates).
- Remove the `Math.random()` marker fallback in `property-map.tsx` (skip the marker and say "location unknown").
- Make `registry.ts` stop printing "production" for unknown values (a temporary fix; stage 1 replaces it).

Depends on: nothing.

Tested by:
- New route tests that call the handlers with a second tenant's token and expect 404.
- A route test for `q=` search against a real temporary SQLite file (the current tests all mock the database).
- `npx vitest run`, `npx tsc --noEmit`, then a manual look at each page.

## Stage 1: foundation

Delivers (all in the contracts file):
- `ProviderRun` and `ExternalCache` tables, added with `prisma db push` (back up `prisma/dev.db` first).
- `src/lib/external/http.ts` with `fetchExternal()`: timeout, retries on 429 and 5xx, per-host spacing, cache, and error messages that never contain a key.
- `src/lib/providers/health.ts` with `ProviderHealth`, `recordProviderRun()`, `getAllProviderHealth()`. Five stub files `src/providers/{news,courts,maps,property-market,land-records}/index.ts`, each exporting `checks = []`.
- `GET /api/integrations/status` (`?live=1` runs checks; admin and manager only) and the page `/integrations`.
- New flags in `.env.example`: `ENABLE_GDELT`, `ENABLE_NEWSAPI`, `NEWS_API_KEY`, `ENABLE_OSM`, `NOMINATIM_USER_AGENT`, `NOMINATIM_EMAIL`, `ENABLE_MAHABHUMI`, `MAHABHUMI_*`, `ENABLE_ECOURTS`, `ECOURTS_*`. Accept both `ECOURTS_API_BASE` and `ECOURTS_API_BASE_URL`.
- `ENABLE_ECOURTS=false` actually turns off billed searches in `court-search/route.ts`. Also require a permission for the GET, and cache results.
- Rate-limit and attach a per-day cap to any billed route.

Depends on: stage 0.

Tested by:
- Unit tests for `fetchExternal` with a fake `fetch`: timeout, retry with `Retry-After`, 401 gives `AUTH`, cache hit does not call the network, no key in any error text.
- A test that `recordProviderRun` writes a row and that `getAllProviderHealth` reports `NOT_CONFIGURED` when a flag is off and never `CONNECTED` without a successful run.
- Route test: non-admin gets 403 on `?live=1`.

## Stage 2: news and courts

Can run in parallel with stage 3 once stage 1 is done.

News delivers:
- `src/providers/news/`: GDELT client (free, no key) and NewsAPI client (key needed).
- `GET /api/news/search` and `GET /api/properties/:id/news/live`. The query is built from locality, project and developer. Never owner names.
- `/news-intelligence` gets two tabs: Live (with source link and retrieval time) and Demo (stored articles, clearly marked `DEMO_DATA`).
- Sentiment for live articles must be computed or left empty. It must not be invented. Live news does not enter the risk score until a reviewer links an article (same rule as courts).

Courts delivers:
- `src/providers/courts/` wraps the existing `src/modules/court/*`.
- `GET /api/courts/sources`: a plain list of official sources (eCourts services, NJDG) and what each can and cannot do. Only the billed eCourtsIndia API is usable by software. The official eCourts portal needs a captcha, so it is `ACCESS_REQUEST_REQUIRED`.
- `/court-cases` gets the same Live and Demo split. Stored cases move to `DEMO_DATA`.

Depends on: stage 1.

Tested by:
- Fixture-based tests with saved real responses (sanitised) for GDELT and NewsAPI parsing.
- A test that the news query builder never contains an owner or occupant name.
- A test that a demo row can never be returned with `live: true`.
- One manual live call per free provider, recorded in `ProviderRun`, checked on `/integrations`.

## Stage 3: maps and market

Delivers:
- `src/providers/maps/`: Nominatim geocoding of one property at a time. Cached for a long time, 1.1 s spacing, a proper `User-Agent`, never autocomplete. This follows the Nominatim usage policy.
- `GET /api/geo/geocode?propertyId=`. Save the result with its source and precision. Replace the synthetic coordinate only when the geocoder returns a match at locality level or better, and keep a `coordinateSource` so the map can show "approximate" or "geocoded".
- `src/providers/property-market/`: statistics from the Kaggle listings already in `data/pune-real-estate`. `GET /api/market/comparables` and `/api/market/summary`, and a `/market` page. Label it "asking prices, one snapshot", as the ML report does.
- `/map` shows the coordinate source per marker and an OSM attribution.

Depends on: stage 1 (fetch, cache, health). A schema change for `coordinateSource` must be done through the architect step in stage 1.

Tested by:
- Mocked Nominatim responses; test that requests are spaced and cached.
- Test that a failed geocode leaves the old value and records an error.
- Test comparables and summary against numbers computed by hand from the CSV.
- Visual check of the map with synthetic, approximate and geocoded markers.

## Stage 4: land records

Delivers:
- `GET /api/properties/:id/land-records`: land facts derived from the property's own uploaded 7/12 documents (existing OCR, no new third party), plus the Mahabhumi access status.
- `src/providers/land-records/` with a `mahabhumi` check that reports `ACCESS_REQUEST_REQUIRED` unless `ENABLE_MAHABHUMI=true` and credentials exist. No scraping of the public Bhulekh pages, which need a captcha.
- `/land-records` page. It shows what was read from documents and why live data is not connected.
- Decide the default for `AI_SCAN_READING`. Recommended: `off` unless the user opts in per upload, so no document is sent out by accident.
- Remove or clearly mark `data/seed/gov-records.json`.

Depends on: stage 1. Real live data depends on a government decision (see blockers).

Tested by:
- Existing OCR and extractor tests plus new route tests.
- A test that with the default flags no third-party call is made while processing a document (fake client that fails the test if called).
- Manual: upload one test 7/12 and check the page text.

## Stage 5: ML

Delivers:
- Retrain `price_tier` when new properties arrive (manual command first, then a button for admins).
- Fix the Docker gap: either add Python to the runner image or move prediction to a small separate service. Smallest option: keep the stored predictions and disable the "re-run" button in Docker with a clear message.
- Add real labels only if real outcomes appear. Until then the risk surrogate stays "Demonstration only". Do not add a "risk accuracy" claim to any page.
- Optional: use geocoded coordinates and market comparables as features, and compare against the 0.512 test accuracy baseline.

Depends on: stages 3 and 4 if new features are used. Otherwise independent.

Tested by:
- Rerun `npm run ml:train` and compare with `ml/MODEL_REPORT.md`. Keep the 60/20/20 split and look at the test set once.
- `__tests__/unit/ml` route tests. Add a test for the Docker "no Python" message.

## Stage 6: integration

Delivers:
- The property report merges live and demo data, each section tagged with `source`, `retrievedAt` and `live`.
- Sidebar links for `/integrations`, `/land-records` and `/market` (the architect adds these last).
- Risk engine inputs record whether a court case or news item is live, linked by a reviewer, or demo. Demo items should not raise a risk score in any export.
- Update `README.md`, `.env.example` and `docs/README.md`. Commit `PROVIDER_CONTRACTS.md`.
- Security fixes still open from the audit: refuse to start in production with default JWT secrets, review self-registration into existing tenants, add a basic Content-Security-Policy.

Depends on: stages 2 to 5.

Tested by:
- Full `npx vitest run` and `npx tsc --noEmit`.
- `npm run lint` and `npm run build`.
- Docker: `docker compose up --build`, then `/api/health` and a login.
- A walk-through of every page with each provider on and off, checking that nothing demo is shown as live.

## Blockers that need the user

| Blocker | Why it matters | Options |
|---|---|---|
| NewsAPI key | NewsAPI needs a key (`NEWS_API_KEY`). The free developer tier is limited and for development use. | Sign up at the NewsAPI site and add the key to `.env`. Or skip it: GDELT needs no key, so stage 2 still delivers news. |
| Government portal access (Mahabhumi / Bhulekh / eCourts official) | They need a login, payment or captcha, and some have terms that forbid automated access. The contracts file says not to work around this. | Apply for official access or an API agreement. Until then show "access requested, not connected". Land facts come only from documents the user uploads. |
| Budget Rs 0 versus billed eCourtsIndia | The only software-usable court source found is billed (about Rs 0.60 per search, Rs 1.50 per case, per the code comments). Phase 2 says billed providers stay off. | (a) Keep it off and use demo cases labelled as such. (b) Turn it on with a small cap the user chooses. (c) Use it only for the final demo. The user decides. |
| AI scan reading | With a key set, documents leave the machine. | Keep off by default, or accept it per upload. |
| Nominatim contact | The policy asks for a real `User-Agent` and an optional contact email. | User chooses whether to give an email. Leave empty if not. |
| Kaggle licence | `data/pune-real-estate/README.md` says the licence is not recorded. | Check the licence before sharing the CSV outside the college. |
| Real documents | `B:\7-12` and stored documents hold real people's data. | Keep them out of git, test fixtures and any external call. |

## Order summary

0 fix existing faults, then 1 foundation, then 2 news and courts and 3 maps and market (parallel), then 4 land records, then 5 ML, then 6 integration. Stage 0 and 1 are the only hard prerequisites. Each later stage ships by itself.
