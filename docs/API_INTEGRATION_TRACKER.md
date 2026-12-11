# API integration tracker

Statuses follow [architecture/PROVIDER_CONTRACTS.md](architecture/PROVIDER_CONTRACTS.md): CONNECTED / NOT CONFIGURED / ACCESS REQUEST REQUIRED / UNAVAILABLE / ERROR / DEMO DATA. A provider is CONNECTED only after a real call through the app's own provider code succeeded and was recorded. The app enforces this: the `/integrations` page shows CONNECTED only when a successful `ProviderRun` exists, except for sources that run locally.

These are the results from the live check on 2026-12-07. Provider details are in [api/](api/).

| Provider (id) | Status | Evidence | Key needed | Cost | Next step |
|---|---|---|---|---|---|
| NewsAPI (`newsapi`) | **CONNECTED** | 8 successful calls, 78 articles through `/api/news/search` | Yes, `NEWS_API_KEY` (set in local `.env`) | Free Developer plan: 100 requests/day, 24 h delay, development use only | Keep the 1 h cache; a paid plan is needed before any production use |
| GDELT DOC 2.0 (`gdelt`) | **CONNECTED** | 10 articles in 17 s on 2026-12-11 through the app's GDELT client. From this network the TLS handshake takes about 10 s, so GDELT calls use a `node:https` path with a 30 s connect timeout (Node's fetch gives up at 10 s). GDELT still rate-limits: 1 request per 5 s, and bursts get HTTP 429 | No | Free | Keep the 30 min cache and 5 s spacing; the page falls back to NewsAPI when GDELT refuses |
| Nominatim (`nominatim`) | **CONNECTED** | 5 successful calls; `pune-0002` geocoded to Kharadi at locality precision | No | Free (1 request/s, no bulk) | `ENABLE_OSM=false` switches it off |
| OSM tiles (`osm-tiles`) | **CONNECTED** | 3 successful checks; the map renders tiles with attribution | No | Free | — |
| Overpass (`overpass`) | **ERROR** | 5 calls, all HTTP 502 from the public server | No | Free | Retry later; remove the "Nearby places" button if it stays down |
| Kaggle Pune listings (`kaggle-market`) | **CONNECTED** (local) | 925 listings used for market statistics | No | Free (Apache 2.0) | Always labelled as a historical snapshot of asking prices, not live |
| Leaflet (library) | In use | Map renders | No | Free (BSD 2-Clause) | — |
| Tesseract OCR (`ocr-tesseract`) | **CONNECTED** (local) | Runs on this machine; documents are never sent out by it | No | Free | — |
| AI provider (`ai-provider`) | **UNAVAILABLE** until a call is recorded | A key is set. Calls are now recorded, so the first real AI call (for example "Explain with AI") will mark it CONNECTED | Yes | Paid per use; free tier on Gemini | Optional |
| Mahabhumi / Bhumi Abhilekh (`mahabhumi`) | **ACCESS REQUEST REQUIRED** | No public API. Portals need a captcha, login or payment; one host failed its TLS certificate check | No public key exists | Free view (captcha); signed copies about ₹15 | Institutional request: a college letter to the Settlement Commissioner and Director of Land Records, Pune |
| eCourts official (`ecourts-official`) | **ACCESS REQUEST REQUIRED** | No API; a captcha on every search | No | Free | Manual search on the official portal; link the result by hand |
| NJDG (`njdg`) | **UNAVAILABLE** | Aggregate statistics only; cannot identify a property's disputes | No | Free | Link-out only |
| eCourtsIndia (`ecourtsindia`) | **UNAVAILABLE** until a search is recorded | A key is set. Every search is billed, including searches with no results, so it was not tested | Yes (billed) | ₹0.60 per search, ₹1.50 per case detail | Set `ENABLE_ECOURTS=false` to keep the ₹0 budget |
| Stored court cases | **DEMO DATA** | 121 seeded cases, badged "Sample data" | n/a | n/a | — |
| Generated news articles | **DEMO DATA** | 20 generated articles on the demo tab, without clickable links | n/a | n/a | — |
| IGR eASR ready reckoner | UNAVAILABLE | Interactive form only; no API or bulk download | No | Free | Optional manual reference rates |
