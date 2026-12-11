# API access requirements (summary)

All providers researched on 2026-12-07. Budget: ₹0/month. Details and sources are in the per-provider files in this folder.

| Provider | Contract id | Key / credential | Free limits | Cost | Auth | Readiness |
|---|---|---|---|---|---|---|
| GDELT DOC 2.0 | `gdelt` | None | One request per 5 s (from the API's 429 message); 250 records per call; ~3-month window | Free | None | Possible now; **throttled in testing**, pending test |
| NewsAPI | `newsapi` | `NEWS_API_KEY` from https://newsapi.org/register | 100 requests/day, 24 h delay, 1 month history, **development use only** | Free (Developer) | `X-Api-Key` header | Needs key |
| OSM tiles | `osm-tiles` | None | Fair use; no bulk/prefetch/offline; honour cache headers | Free | User-Agent / Referer | In use now |
| Nominatim | `nominatim` | None (`NOMINATIM_USER_AGENT`, optional `NOMINATIM_EMAIL`) | Max 1 request/s, no autocomplete, no bulk, cache results | Free | User-Agent | Possible now; live call passed |
| Leaflet | n/a | None | n/a (library, BSD 2-Clause) | Free | n/a | In use now |
| Mahabhumi / Bhumi Abhilekh | `mahabhumi` | **No API exists**; signed copies need a citizen login, captcha and prepaid wallet | Free view needs captcha | Paid per signed copy | Login / OTP / captcha | ACCESS REQUEST REQUIRED |
| eCourts (official) | `ecourts-official` | None; no API | Captcha on every search | Free | Captcha | ACCESS REQUEST REQUIRED (manual links only) |
| NJDG | `njdg` | None; no API | Public aggregate dashboards; drill-downs need captcha | Free | None / captcha | Unavailable as API (link-out, district context only) |
| eCourtsIndia partner API | `ecourtsindia` | `ECOURTS_API_KEY` (Bearer) from ecourtsindia.com | ₹200 signup credit; up to 50,000 requests/day | ₹0.60 per search, ₹1.50 per case detail (PAYG) | Bearer header | Code exists; billed, keep gated |
| Kaggle Pune listings | `kaggle-market` | None for the public file (`kagglehub`) | n/a | Free | n/a | Data already in repo (Apache 2.0) |
| IGR eASR ready reckoner | (none yet) | None | Interactive form only; no bulk download | Free | None | Manual lookup only |
| data.gov.in | (none yet) | data.gov.in API key for its API (account) | n/a | Free | API key | No relevant current Pune price dataset found |

## Can be done now without credentials

- GDELT news search (build with ≥5 s spacing, caching and plain-text error handling).
- Nominatim geocoding, one property at a time, cached.
- OSM tiles with Leaflet (already working).
- Market statistics from the Kaggle listings already in the repo.
- Static "official sources" pages for eCourts, NJDG and Mahabhumi with links and access status.

## Needs a key from the user

- NewsAPI (`NEWS_API_KEY`), free, see [../API_KEY_SETUP.md](../API_KEY_SETUP.md).
- eCourtsIndia (`ECOURTS_API_KEY`), billed after the signup credit; optional.

## Needs institutional access (no public route)

- Mahabhumi land records (7/12, 8A, property card, mutations, maps): written request from the college to the Settlement Commissioner and Director of Land Records, Pune.
- eCourts case data in bulk: no published route; the eCommittee owns the data. Manual, captcha-based lookups only.
- IGR registered-transaction data: the department's data policy plans paid data partnerships; ask the Inspector General of Registration, Pune, for academic access.
