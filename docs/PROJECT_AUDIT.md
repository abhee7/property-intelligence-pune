# PropIntel project audit

Date of audit: 2026-12-07. Scope: the repository at `B:\College\TY\EDI\Project\propintel`, branch `main`.


> Note on timing. This audit was written against the repository as it stood when the audit began (all findings and the test totals above). While the audit ran, other work started adding the phase-2 foundation: new untracked files appeared under `src/lib/external`, `src/providers`, `src/app/api/integrations`, `src/app/(dashboard)/integrations` and `src/lib/providers/health.ts`, and `src/lib/providers/registry.ts`, `prisma/schema.prisma` and `.env.example` show as modified in `git status`. Rows below that say phase-2 code is "Missing" or describe `registry.ts` as it was are therefore out of date for those files. I did not review that new code, and the test and `tsc` totals do not cover it.

## 1. How this audit was done

Verified by running:

- `npx vitest run`: **24 test files passed, 493 tests passed, 0 failed** (about 3 s).
- `npx tsc --noEmit`: **no errors** (no output).
- One direct query against the local SQLite file `prisma/dev.db` (read only). It confirmed the search bug in section 4 and gave these row counts: 121 court cases, 20 news articles, 956 properties, 1 tenant.

Everything else below is from **reading code only**. I did not run `next build`, `npm run lint`, the dev server, the Docker build, the Python ML scripts, or any page in a browser. So "Implemented" means the code exists and looks complete. It does not mean I saw it work end to end.

I did not read the values in `.env`. I only know which variable names it defines (see 3.1). I do not know whether the AI or eCourts keys are filled in.

Important limit of the tests: nearly all tests call pure functions or use a mocked database (`src/lib/test/setup.ts`, `__tests__/unit/ml/ml-routes.test.ts`). No test calls an API route against a real database. That is why the bug in section 4 passes CI.

## 2. Status by area

Status words: Implemented, Partial, Mocked (sample data), Broken, Missing.

| Area | Status | Evidence and notes |
|---|---|---|
| Repo, scripts, CI | Implemented | `package.json` has dev, build, test, typecheck, db and ML scripts. `.github/workflows/ci-cd.yml` runs lint, tsc, vitest, build and two Docker builds. Not run by me. |
| Database | Implemented | `prisma/schema.prisma`, SQLite, 32 models. No `prisma/migrations` folder; setup uses `prisma db push`. Fine for a prototype. No schema history. |
| Auth (login, register, refresh, logout) | Implemented, with issues | `src/app/api/auth/*`, `src/lib/auth/jwt.ts` (own HS256 code), bcrypt passwords, 15 min access token, 7 day refresh. Issues in section 5. |
| RBAC | Implemented | `authenticate(request, { requiredRole, requiredPermission })` in `src/lib/auth/middleware.ts`. Role matrix in `src/lib/auth/types.ts` (admin, agency_admin, broker, land_owner). Unit tests in `__tests__/unit/auth/rbac.test.ts`. |
| Tenant isolation on routes | Partial | Most routes filter by `auth.tenantId`. Three do not (section 5). |
| Provider registry (`PROVIDER_*`) | Mocked (labels only) | `src/lib/providers/registry.ts` only reads env vars and prints a label. See 3.2. |
| Property CRUD and list | Implemented | `src/app/api/properties/*`, `src/modules/properties/property.service.ts`. |
| Document upload and storage | Implemented | `src/app/api/documents/*`, `src/lib/storage/storage.ts`. Local disk only (`PROVIDER_STORAGE=s3` is commented-out code). Type and 25 MB limit checked. |
| OCR (Tesseract eng+mar) | Implemented | `src/modules/documents/ocr/ocr.engine.ts`: sharp preprocessing, PDF text layer, else render and OCR, English pass first, then eng+mar. Needs `ocr-data/` (`npm run ocr:setup`). Not run by me. |
| 7/12 field extraction | Implemented | `field-extractor.ts` (506 lines), `layer-numerals.ts`, tests in `__tests__/unit/documents/*`. The report says name accuracy 35/37 on five scans, tuned on the same scans (`UPGRADE_REPORT.md` section 7). Treat as unproven on new scans. |
| AI scan reading and transliteration | Partial (optional) | `claude.reader.ts`, `transliteration.ts`, `src/lib/ai/*`. Off with no key. With a key, the default `AI_SCAN_READING=fallback` sends the document image to a third party. See section 5. Tests use fake clients; no live call was made. |
| Document verification and review | Implemented | `verification.ts`, `review.ts`, `consistency.ts`, API `properties/[id]/document-consistency`. |
| Duplicate / conflict matching | Implemented | `src/modules/matching/*`. Plain Levenshtein and similar scores, no ML. Tests in `__tests__/unit/matching`. |
| Rule-based risk engine | Implemented | `src/modules/risk/risk.engine.ts`: five weighted factors plus red-flag floors. Deterministic and tested. Its **inputs** for court and news are sample data (section 4). |
| Risk narrative (AI text) | Partial (optional) | `risk.narrative.ts`. Rule-based text by default; Claude or Gemini only if a key is set. |
| ML module | Implemented, small scope | `ml/train.py`, `ml/predict.py`, `src/modules/ml/ml.service.ts`, artifacts in `ml/artifacts`. Details in 3.5. |
| Ownership timeline | Implemented | `src/modules/ownership/ownership.service.ts`. Built from stored data only. |
| Reports | Implemented | `src/modules/reports/report.service.ts` and the page `properties/[id]/report`. It has a "what is real and what is sample" box and tags sample cases. This is good practice and the model for other pages. |
| Court cases (stored) | Mocked (sample data) | 121 seeded cases. `data/seed/court-cases.json`, `prisma/seed-generator.ts`, `prisma/import-pune-dataset.ts`. Page `court-cases/page.tsx` has no sample label. |
| Court live search (eCourtsIndia) | Implemented, but unguarded | `src/modules/court/ecourts.client.ts`, `court-lookup.service.ts`, route `properties/[id]/court-search`. Billed per call. Any logged-in role can trigger the billed GET. No `ENABLE_ECOURTS` flag yet. Not run live by me. |
| News intelligence | Mocked (sample data) | 20 generated articles. Details in section 4. |
| Map | Partial | Leaflet and OSM tiles work in code (`src/components/shared/property-map.tsx`). Coordinates are synthetic. Details in section 4. |
| Analytics and dashboard | Implemented | `src/modules/analytics/analytics.service.ts`, `src/app/api/dashboard`. Numbers are real aggregates over the sample-heavy database. |
| Notifications | Partial | In-app only (`notification.service.ts`). No email or SMS provider (UI text says so). |
| Admin panel | Implemented | `api/admin/*`, `admin.service.ts`. Needs role admin. |
| Management pages (users, brokers, owners) | Partial | The three pages in `src/app/(dashboard)/management/*` start with hard-coded demo people and replace them once the API answers. `api/management/users` has a search bug (section 4). |
| Settings page | Partial | `settings/page.tsx` falls back to a hard-coded demo email text. |
| Dockerfile and compose | Implemented | Multi-stage, non-root user, healthcheck, one data volume. Not built by me. Known gap: no Python in the runner image, so "re-run prediction" fails in Docker (`UPGRADE_REPORT.md` section 7). Compose has default JWT secrets (section 5). |
| `.env.example` | Implemented | Lists names and comments only. It does not yet list the phase-2 flags (`ENABLE_*`, `NEWS_API_KEY`). |
| Docs | Partial | README, `docs/README.md`, `VIVA_PREP.md`, reports. `docs/architecture/PROVIDER_CONTRACTS.md` is untracked in git. |
| Phase-2 code (`src/lib/external`, `src/providers/*`, `/api/integrations/status`) | Missing | None of it exists yet. A backup `prisma/dev.db.before-providers-20261207.bak` suggests it was about to start. |
| Real government land records (Mahabhumi) | Missing | Only OCR of uploaded 7/12 files. `PROVIDER_GOV_RECORDS` does nothing. |
| News from real sources | Missing | No RSS, GDELT or NewsAPI code. Source rows hold made-up feed URLs. |
| Geocoding | Missing | No geocoder anywhere. |

## 3. Details by area

### 3.1 Environment variables (names only)

`.env` defines these names: `DATABASE_URL`, `REDIS_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `NEXT_PUBLIC_APP_URL`, `PROVIDER_OCR`, `OCR_LANGS`, `OCR_MAX_PDF_PAGES`, `PROVIDER_GOV_RECORDS`, `PROVIDER_COURT_RECORDS`, `PROVIDER_NEWS`, `PROVIDER_AI_AGENT`, `PROVIDER_NOTIFICATION`, `PROVIDER_RISK_ENGINE`, `PROVIDER_STORAGE`, `PROVIDER_VERIFICATION`, `GEMINI_API_KEY`, `ANTHROPIC_API_KEY`, `AI_NARRATIVES`, `AI_SCAN_READING`, `ECOURTS_API_KEY`.

`REDIS_URL` is not used by any code (grep found none). Rate limiting is an in-memory map.

`.env` is in `.gitignore` and is not tracked by git (checked with `git ls-files` and `git check-ignore`). Good.

### 3.2 What each `PROVIDER_*` value really does

Code that reads them: `src/lib/providers/registry.ts` and `src/lib/storage/storage.ts`.

| Variable | Real effect |
|---|---|
| `PROVIDER_OCR`, `PROVIDER_GOV_RECORDS`, `PROVIDER_NEWS`, `PROVIDER_NOTIFICATION`, `PROVIDER_RISK_ENGINE`, `PROVIDER_AI_AGENT` | None. They only set a label on the admin page. Unset becomes "mock". **Any other value is shown as "production"**, even though no such provider exists. |
| `PROVIDER_COURT_RECORDS` | Label only. If `ECOURTS_API_KEY` is set, the admin page shows "ecourtsindia (live search), production". The stored cases are still sample data. |
| `PROVIDER_STORAGE` | The only one with behaviour. `local` and any other value both give local disk (the S3 branch is commented out). |
| `PROVIDER_VERIFICATION` | Not read anywhere. |

So the "providers" panel can say "production" for things that are fake. This is the main mislabel in the admin area.

### 3.3 API routes

36 route files under `src/app/api`. All except `health`, `auth/login`, `auth/register`, `auth/refresh` and `auth/logout` call `authenticate()`. Role or permission checks are used on admin, analytics, documents, matching, properties (write), risk, prediction and court-search (POST). Many read routes check only that the user is logged in.

### 3.4 Dashboard pages

`src/app/(dashboard)`: dashboard, properties (list, new, detail, report), document-verification, matching, risk-analysis, court-cases, news-intelligence, map, analytics, ml-models, notifications, management (3), admin, settings. All exist as files. I did not render them.

### 3.5 ML

Source: `ml/MODEL_REPORT.md`, `docs/architecture/UPGRADE_REPORT.md`, `ml/artifacts/*/metrics.json`.

- `price_tier`: real labels (tier of asking rate per sq ft from a public Kaggle listing file, 820 usable rows). Selected model xgboost. Test accuracy 0.512, macro F1 0.514, ROC-AUC 0.701, on 164 rows. That is weak and the report says so. It predicts a tier of asking price, not a valuation or a risk.
- `rule_surrogate`: copies the rule engine's own risk level. Test accuracy 0.990, but 863 of 956 rows are "MODERATE", and the labels come from the same rules and generated data. It proves nothing about real-world risk. The UI marks it "Demonstration only" (`ml-models/page.tsx`, `src/components/intel/panels.tsx`). Good.
- Prediction needs Python at run time (`execFile` in `ml.service.ts`). It does not work in the Docker runner image.
- The price model never changes a risk score (comment in `risk.engine.ts`).

### 3.6 Court (`src/modules/court`)

- eCourtsIndia partner API, Bearer key from `ECOURTS_API_KEY`, base from `ECOURTS_API_BASE`. Comment in the client says about Rs 0.60 per search with results and Rs 1.50 per case detail.
- Search only returns candidates. A case joins the property (and the risk score) only when a person links it (`linkCaseToProperty`, `LIVE_RECORD` link type). Good design.
- Gaps: no `ENABLE_ECOURTS` switch; the GET search needs login only (no permission, no per-user or per-day cap); no cache, so repeated clicks bill again; the search sends the property's owner name to the provider (`lookupForProperty`).

### 3.7 Map

Library: `leaflet` loaded dynamically. Tiles: `https://tile.openstreetmap.org/{z}/{x}/{y}.png` with attribution. Leaflet CSS and marker icons come from `unpkg.com` (a CDN call at run time). OSM's tile policy forbids heavy use; fine for a demo, not for production traffic.

Where coordinates come from: `Address.latitude/longitude` in the database. For the 930 listing properties these are "locality centre plus or minus about 400 m", set by `src/modules/dataset/pune-dataset.ts` and tagged `metadata.synthetic: ["coordinates"]`. For older seed rows (`prisma/seed.ts`, `seed-generator.ts`) they are random points around 18.52, 73.85. No geocoder is used. So a marker shows a rough area, not the real plot.

## 4. Sample, generated or synthetic data that could be mistaken for real

| # | What | Where it comes from | How it is labelled in the UI | Risk |
|---|---|---|---|---|
| 1 | 121 court cases, with parties, hearings and stay orders | `data/seed/court-cases.json`, `prisma/seed-generator.ts`, `prisma/import-pune-dataset.ts` (names and case numbers are invented) | `court-cases/page.tsx` and `api/court-cases` show them with no sample label. The report page does tag them (`synthetic` flag in `report.service.ts`). | High. A stay order here lifts a property's risk score and can look like a real case. |
| 2 | 20 news articles, sources, entities | `prisma/seed-generator.ts` (`generateNewspaperArticles`), `data/seed/newspaper-articles.json`. Headlines are invented. Article body is the literal text "placeholder text for the prototype". | One small subtitle: "prototype data set, no live crawling" (`news-intelligence/page.tsx`). No label on the property page (`api/properties/[id]/news`). | High. |
| 3 | Fake article URLs and feed URLs | URLs like `sakal.com/pune/<date>/<random>` and `sakal.com/rss/pune` are made up. The page shows a "View Source Article" link to them. | None. | High. The link looks real and leads nowhere real. A real publisher's name is attached to invented headlines. |
| 4 | News sentiment | Set by article index (first 6 positive, next 8 neutral, last 6 negative), with random scores. Not computed from text. | None. | High. It feeds the "News sentiment" risk factor (`risk.service.ts`). |
| 5 | News-to-property links | Random: 60% of articles linked to `properties[i % n]`. Match type and relevance are random. | None. | High. |
| 6 | `gov-records.json` (land records, mutations, owners) | `data/seed/gov-records.json`, invented. Not used by any `PROVIDER_GOV_RECORDS` code. | Not shown as live anywhere that I found. | Medium (dead data). |
| 7 | Property survey numbers, owners, brokers, PIN codes, coordinates | `src/modules/dataset/pune-dataset.ts`. The listing facts (price, area, BHK, society) are real asking data from Kaggle. The legal fields are generated. | `metadata.synthetic` lists generated fields. `data/pune-real-estate/README.md` explains it. The property page and report mention it; the list and map do not. | Medium. |
| 8 | 14 synthetic relistings and 12 ownership-conflict properties | `pune-dataset.ts` (`source: "synthetic:relisting"`, `"synthetic:ownership-conflict"`) | Metadata only. | Medium. They drive "duplicate" and "conflict" matches. |
| 9 | Map markers | Section 3.7. Also, `property-map.tsx` uses `Math.random()` to place a marker when a property has no coordinates, so it moves on every render. | None. | Medium. A fake position is drawn as if known. |
| 10 | Management pages | Hard-coded demo people shown first (`management/*/page.tsx`) | None. | Low. |
| 11 | Risk levels | 863 of 956 are MODERATE. Scores come from rules over generated legal data. | Report page note. | Medium. |
| 12 | `rule_surrogate` accuracy 99% | Model copies the rule engine | Marked "Demonstration only". | Low (labelled). |
| 13 | Admin "providers" panel | Section 3.2. Shows "production" for any non-"mock" value. | None. | Medium. |
| 14 | Demo logins (`*@sahyadri-demo.com`, shared demo password) | Printed in `docker-compose.yml`, `README.md`, `DEMO.md`, seeds | n/a | See section 5. |

Also: the demo dataset includes people's names. Documents uploaded into the database and the folder `B:\7-12` hold real people's names. This audit does not quote any of them.

### Broken: text search throws on SQLite

`mode: "insensitive"` is not supported by Prisma on SQLite. I ran one query against `prisma/dev.db` and got `Unknown argument 'mode'`. These routes pass `mode` whenever the `q` (or `court`) parameter is given, so they return HTTP 500:

- `src/app/api/court-cases/route.ts` (`q`, `court`)
- `src/app/api/news-intelligence/route.ts` (`q`)
- `src/app/api/management/users/route.ts` (`q`)

The pages filter in the browser instead (`court-cases/page.tsx`, `news-intelligence/page.tsx`), so most users will not hit it. Any API client, and phase-2 search, will. SQLite `contains` is already case-insensitive for ASCII, so removing `mode` fixes it.

## 5. Security observations

| # | Observation | Evidence | Severity |
|---|---|---|---|
| 1 | Missing tenant check on three routes. Any logged-in user from any tenant who knows a property id can read its court cases, news mentions and document list (names of uploaders included). | `src/app/api/properties/[id]/cases/route.ts`, `.../news/route.ts`, `.../documents/route.ts` query by `propertyId` only. Compare with `.../risk/route.ts`, which uses `findFirst({ id, tenantId })`. Ids are cuid or custom strings, so guessing is hard, but ids appear in URLs and exports. | Medium |
| 2 | Anyone can self-register into an existing tenant by typing its slug, as broker or land_owner. They then see that tenant's data. | `src/app/api/auth/register/route.ts` (finds tenant by `tenantSlug`; creates one if missing). `role` is limited to broker and land_owner, so no admin escalation. | High for any real deployment, low for a demo. |
| 3 | Fallback JWT secrets in source and in compose. If env vars are missing, tokens are signed with a public string. Docker compose does the same. | `src/lib/auth/jwt.ts` lines 9-10; `docker-compose.yml` `JWT_*_SECRET` defaults. | High if deployed unchanged. The code should refuse to start in production without real secrets. |
| 4 | Tokens kept in `localStorage` (readable by any script on the page). | `src/lib/auth/auth-provider.tsx` (`localStorage.setItem`). | Medium |
| 5 | Rate limiting is in memory and per process; trusts `X-Forwarded-For`. Only login and register use it. Lost on restart. | `src/lib/auth/middleware.ts` (`rateLimit`, `getClientIp`). `REDIS_URL` is set but unused. | Low to medium |
| 6 | Billed API can be triggered by any role, with no cap or cache. | `properties/[id]/court-search/route.ts` GET uses `authenticate(request)` only. | Medium (money) |
| 7 | With an AI key and default `AI_SCAN_READING=fallback`, an uploaded land document is sent to Anthropic or Google. Transliteration (`AI_TRANSLITERATION=auto`) sends name text. The code comment admits this. It conflicts with the phase-2 rule "uploaded documents are never sent to a third party". | `claude.reader.ts` header; `ocr.service.ts` lines 188-215; `docker-compose.yml` defaults. | Medium (privacy) |
| 8 | Court search sends the owner's name to a third party. | `court-lookup.service.ts` (`lookupForProperty`). By design, but it is personal data. | Low to medium |
| 9 | `.env` is ignored by git and not tracked. `.env.example` has names only. Real scans folder `real-scans/` is ignored. No secret found in tracked files by my reading (I did not run a secret scanner). | `.gitignore`, `git ls-files`. | OK |
| 10 | `/api/health` is public and returns error text from the database (`err.message`) and memory data. | `src/app/api/health/route.ts`. | Low |
| 11 | Uploaded files are checked by claimed MIME type and size (25 MB), not by file content. | `document.service.ts` lines 85-89. | Low |
| 12 | Security headers are set (frame deny, nosniff, referrer). No Content-Security-Policy and no HSTS. | `next.config.ts`. | Low |
| 13 | Docker image runs as the `node` user and the secrets are passed as environment variables, not baked in. | `Dockerfile`, `docker-compose.yml`. | OK |
| 14 | Using `prisma` through a try/catch stub: if the real client fails to load, `src/lib/db/client.ts` silently returns an empty fake client, so the app can run while storing nothing. | `src/lib/db/client.ts`. | Medium (hides failures) |
| 15 | `next build` is set to fail on type and lint errors (good). Two password libraries are installed (`bcrypt` and `bcryptjs`). | `next.config.ts`, `package.json`. | Info |

## 6. Findings that need a decision

1. Fix or remove `mode: "insensitive"` (3 routes).
2. Label or hide stored court cases and news on every page, not only the report.
3. Add tenant checks to the three property sub-routes.
4. Make the provider panel tell the truth (phase 2 replaces it with real health checks).
5. Decide about AI scan reading: keep as opt-in only, and off by default.
