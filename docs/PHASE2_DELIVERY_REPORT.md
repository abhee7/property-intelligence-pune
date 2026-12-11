# Phase 2 delivery report: real external data

Date: 7 December 2026. Budget: ₹0 a month. Related documents:
- [PROJECT_AUDIT.md](PROJECT_AUDIT.md)
- [IMPLEMENTATION_ROADMAP.md](IMPLEMENTATION_ROADMAP.md)
- [API_INTEGRATION_TRACKER.md](API_INTEGRATION_TRACKER.md)
- [AGENT_TASKS.md](AGENT_TASKS.md)
- [API_KEY_SETUP.md](API_KEY_SETUP.md)
- [architecture/PROVIDER_CONTRACTS.md](architecture/PROVIDER_CONTRACTS.md)

## 1. Audit summary

The full audit is in [PROJECT_AUDIT.md](PROJECT_AUDIT.md). It found these problems, and each one is now fixed:

| Problem | Fix |
|---|---|
| Three property routes (`/cases`, `/news`, `/documents`) returned other tenants' data. | Each route is now scoped to the caller's tenant. |
| Text search on court cases, news and users crashed (Prisma `mode: "insensitive"` is unsupported on SQLite). | Removed the unsupported option. |
| Generated news showed made-up source links on real publisher domains. | The generated articles now sit on a "Demo data" tab without links. |
| The 121 seeded court cases had no sample label. | They now carry a "Sample data" badge and a banner. |
| Map pins were synthetic, and properties without coordinates were placed at random. | Synthetic pins are marked "approximate", properties without coordinates are listed as "no location yet", and a property can be geocoded with Nominatim. |
| The billed eCourtsIndia search was open to every role, with no switch to turn it off. | It now needs the `properties:update` permission, and `ENABLE_ECOURTS=false` turns it off. |

Open audit items need a decision from you (see section 13).

## 2. Agents and tasks

Who owned what is in [AGENT_TASKS.md](AGENT_TASKS.md). Two helper agents ran first: one wrote the audit, the other built the shared foundation (`fetchExternal`, provider health, `/integrations`). Then the five specialist agents ran:

1. **API research.** Wrote `docs/api/*`, the key setup guide, the tracker and the data source list.
2. **Land records.** Built the Mahabhumi status check, land facts from uploaded documents and the Land Record Intelligence page.
3. **Court and news.** Built the GDELT and NewsAPI clients, deduplication, live and demo news views, court data sources, and gating of billed searches.
4. **Maps and market.** Built Nominatim geocoding, the Overpass "nearby places" lookup, the map fixes and the Market page.
5. **ML.** Added EDA, per-class metrics, an explicit anomaly field and versioning by data hash.

The architect wrote the contracts, fixed the security and crash bugs, mounted the new panels, and extended the report and sidebar. It also made CONNECTED depend on a real recorded call and recorded AI calls as provider runs.

## 3. APIs researched

| Area | Providers |
|---|---|
| News | NewsAPI, GDELT DOC 2.0 |
| Maps | OSM tiles, Nominatim, Overpass, Leaflet |
| Land records | Mahabhumi / Bhumi Abhilekh / Digital Satbara |
| Courts | eCourts services portal, NJDG, eCourtsIndia (third party) |
| Market data | Kaggle Pune listings, IGR eASR ready reckoner, data.gov.in |

Each provider has its own file in [api/](api/), and [api/api-access-requirements.md](api/api-access-requirements.md) summarises them.

## 4. Official documentation collected

No documents were downloaded:
- The provider pages are copyrighted, so they are summarised in our own words with their URLs and the date they were read.
- No dataset could be confirmed as licensed for redistribution.
- [../data/SOURCES.md](../data/SOURCES.md) records each source's publisher, URL, access date and licence.

Some pages could not be read:
- Two government hosts failed their TLS certificate checks.
- A few pages need JavaScript or redirect in a loop.

These are listed with access instructions.

## 5. Registration links

- **NewsAPI:** https://newsapi.org/register. The steps are in [API_KEY_SETUP.md](API_KEY_SETUP.md).
- **eCourtsIndia** (optional, billed): https://ecourtsindia.com/
- **Gemini** (optional): https://aistudio.google.com/apikey
- **Without registration:** GDELT, OSM, Nominatim and Overpass need none.
- **Government portals:** Mahabhumi and eCourts have no developer registration.

## 6. APIs successfully connected (real calls, recorded)

| Provider | Result |
|---|---|
| NewsAPI | 78 articles |
| GDELT | 10 articles (after the connect-timeout fix) |
| Nominatim | `pune-0002` geocoded (locality precision) |
| OSM tiles | Map tiles load |
| Kaggle market data (local) | 925 listings |
| Tesseract OCR (local) | Runs on this machine |

## 7. APIs needing your manual authorisation or action

- **Mahabhumi:** an institutional request, by a letter from the college to the Settlement Commissioner and Director of Land Records, Pune (helpline 020-25712712). Until then, upload digitally signed 7/12s you download yourself (about ₹15 each).
- **eCourts:** no API exists. Search manually on the portal and link the case by hand.
- **eCourtsIndia:** a key is set but untested, because every search is billed. Decide whether to keep it on.

## 8. API keys still required

None are needed for the free integrations. `NEWS_API_KEY` is set locally. `MAHABHUMI_*` stays empty because no official API exists.

## 9. Environment setup

The new flags are in `.env.example`:

```
ENABLE_GDELT=true
ENABLE_NEWSAPI=true
NEWS_API_KEY=
ENABLE_OSM=true
NOMINATIM_USER_AGENT="PropIntel academic prototype"
NOMINATIM_EMAIL=
ENABLE_MAHABHUMI=false
MAHABHUMI_API_KEY=
MAHABHUMI_API_BASE_URL=
ENABLE_ECOURTS=
ECOURTS_API_BASE_URL=
```

- `.env` is git-ignored, and keys are only used on the server.
- Error messages have secrets stripped.

## 10. Files

**New:**
- `src/lib/external/http.ts`, `src/lib/providers/health.ts`
- `src/providers/{news,courts,maps,property-market,land-records}/**`
- API routes:
  - `/api/integrations/status`
  - `/api/news/search`
  - `/api/properties/:id/news/live`
  - `/api/courts/sources`
  - `/api/geo/{geocode,nearby,points}`
  - `/api/market/{comparables,summary}`
  - `/api/land-records`
  - `/api/properties/:id/land-records`
- Pages: `/integrations`, `/land-records`, `/market`
- Components: `src/components/intel/{locate-panel,market-panel}.tsx`
- Tests: `__tests__/unit/{providers,news,courts,maps,market,land-records}/`
- Documentation: `docs/api/*` and the documents linked at the top
- Data: `data/{README,SOURCES}.md` and the `raw`, `processed` and `external` folders
- ML: `ml/EDA.md`, `ml/artifacts/price_tier/eda.json`

**Changed:**
- Schema: `prisma/schema.prisma` (ProviderRun, ExternalCache, `Address.geoSource`, `Address.geoUpdatedAt`) and `prisma/seed.ts` (8A extract and Property card document types)
- Config and data docs: `.env.example`, `data/pune-real-estate/README.md`
- Pages:
  - news, courts, map, ML models
  - property detail (location and market panels)
  - report (location, market and official land record sections)
- Navigation: the sidebar
- Routes:
  - court-cases, news-intelligence, users (search crash)
  - property cases, news, documents (tenant scope)
  - court-search (permission and flag)
- Modules and libraries: `ecourts.client.ts`, `registry.ts`, `src/lib/ai/provider.ts`, `report.service.ts`, `ml.service.ts`, the ML models API
- ML: `ml/train.py`, `ml/predict.py` and the artifacts

## 11. ML results (real)

**Price tier** (XGBoost, selected on validation macro-F1). Test accuracy is 0.512 and macro-F1 0.514, where chance is 0.33.

| Class | Precision | Recall | F1 |
|---|---|---|---|
| Low | 0.547 | 0.527 | 0.537 |
| Fair | 0.443 | 0.491 | 0.466 |
| High | 0.560 | 0.519 | 0.538 |

Anomaly flags across 930 listings: 458 in line, 360 somewhat unusual, 112 far from similar listings.

**Statistical market check** (separate from ML; robust z-score within comparables). For `pune-0002` it says "in line" (z = −1.7 against 45 comparables, median ₹12,510/sq ft), while the ML model flags it as "far from" similar listings. The report shows both views, each labelled.

**Rule surrogate.** Test accuracy is 0.990 and macro-F1 0.775. It is a demonstration only.

## 12. Build and test results

| Check | Result |
|---|---|
| `npx vitest run` | 32 files, 557 tests passed |
| `npx tsc --noEmit` | Clean |
| `npm run lint` | 0 errors |
| `npm run build` | Passed; 56 static pages generated |

**Live integration check:** NewsAPI, GDELT, Nominatim, OSM tiles, the Kaggle market data and OCR are CONNECTED. Overpass shows ERROR. Mahabhumi and official eCourts show ACCESS REQUEST REQUIRED. NJDG shows UNAVAILABLE. eCourtsIndia and the AI provider show UNAVAILABLE until their first real call. The stored court cases and generated news are labelled DEMO DATA.

## 13. Remaining limitations and decisions for you

- **GDELT is slow from this network.** The TLS handshake takes about 10 s, so GDELT calls go through `node:https` with a 30 s connect timeout. It still rate-limits bursts (1 request per 5 s).
- **Overpass is unverified.** The public server returned HTTP 502 on every try.
- **Self-registration:** anyone can register into an existing tenant by typing its slug. This needs an invitation or approval step.
- **AI scan reading:** with `AI_SCAN_READING=fallback` and an AI key set, unclear scans are sent to the AI provider. Set it to `off` if documents must never leave the machine.
- **Seeded court cases raise risk scores** (stay orders) although they are sample data.
- **Pune flats have sample 7/12 images attached.** The 43 PNG 7/12s on Pune flats are very likely generated test images. The 12 Gaonkhadi PDFs are real.
- **NewsAPI's free plan is for development only.**
- **The extractor does not read mutation entry numbers.**
- **Prediction re-runs fail in Docker,** because the image has no Python.
- **The UI was checked in the dark theme at desktop width only.**

## 14. How to run

```powershell
npm install
npx prisma db push
npx prisma db seed            # only on a fresh database
npm run ml:install
npm run ml:train
npm run ml:predict
npm run dev
```

Open http://localhost:3000. Use the demo **Admin** account on the login page, then open **Integration Status** in the sidebar and click **Run live checks**.
