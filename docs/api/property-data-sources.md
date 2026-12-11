# Property market data sources

Read on 2026-12-07. Licences for Kaggle datasets come from Kaggle's public dataset metadata (`https://www.kaggle.com/api/v1/datasets/view/<owner>/<slug>` and the dataset list search), which reports the licence the uploader selected.

## Dataset already used by PropIntel

| Field | Value |
|---|---|
| Dataset | "Pune Housing Prices Dataset \| Real Estate Listings" |
| Kaggle ref | `shubham001official/pune-real-estate-listings-dataset` |
| URL | https://www.kaggle.com/datasets/shubham001official/pune-real-estate-listings-dataset |
| Creator | Shubham Sharma (Kaggle user `shubham001official`) |
| Licence | **Apache 2.0** (as declared on Kaggle) |
| Version / updated | v1, 2026-04-07 |
| Size | 194,201 bytes (same size as `data/pune-real-estate/listings.csv`) |
| Origin | The description says it was web-scraped from real-estate listing websites (not named) |
| Used in | `data/pune-real-estate/listings.csv`, `src/modules/dataset/pune-dataset.ts`, `ml/` |

Caveat: Apache 2.0 is the uploader's licence for the compilation. The rows were scraped from commercial listing portals whose own terms may restrict reuse, and the prices are **asking prices, not registered sale prices**. Fine for an academic prototype with attribution; do not present it as official market data. Attribution to show: "Listings: Kaggle dataset by Shubham Sharma (Apache 2.0)".

`data/pune-real-estate/README.md` still says the licence is "not recorded"; [data/SOURCES.md](../../data/SOURCES.md) now records it.

## Other Kaggle datasets (not downloaded)

| Kaggle ref | Title | Licence (declared) | Updated | Use |
|---|---|---|---|---|
| `rohanchatse/pune-house-prices` | pune house prices | CC0 | 2024-08-03 | Possible second sale-listing source |
| `anantsakhare/rental-price-of-indias-it-capital-pune-mh-ind` | Rental price of India's IT Capital - Pune | CC0 | 2021-07-08 | Rent yields; old |
| `kunal15cr/pune-resale-housing-price` | Pune Resale Housing Price data | Apache 2.0 | 2024-02-26 | Resale comparables |
| `tushifire/housing-property-prices-puneindia` | House and property prices in Pune | CC BY-NC-SA 4.0 | 2022-11-05 | Non-commercial, share-alike only |
| `saipavansaketh/pune-house-data` | India House data | ODbL (database) | 2021-05-31 | Share-alike on the database |
| `prathameshf/housing-properties-in-maharashtra-big-cities` | Housing properties in Maharashtra (Big cities) | Unknown | 2022-05-01 | Avoid: no licence |
| `ruchi798/housing-prices-in-metropolitan-areas-of-india` | Housing Prices in Metropolitan Areas of India | CC0 | 2020-09-05 | Multi-city; check whether Pune is included |
| `pratikchoudhary291/india-house-price-prediction-dataset` | India House Price Prediction Dataset | CC0 | 2026-03-03 | Check provenance (may be synthetic) |

Downloading any Kaggle dataset through the official API needs a Kaggle account token; `kagglehub` can fetch public datasets without login, as the existing download script does. Most of these are also scraped listings, with the same caveats.

## Official and public sources

| Source | URL | What it is | Access | Licence / conditions | Readiness |
|---|---|---|---|---|---|
| IGR Maharashtra eASR (ready reckoner / Annual Statement of Rates) | https://easr.igrmaharashtra.gov.in/ (eASR 1.9), https://igreval.maharashtra.gov.in/eASR2.0/ (2.0 beta) | Government guideline rates per zone/village, used for stamp duty | Interactive form/map by division, district, taluka, village. No captcha on the landing page; **no bulk download** offered | No reuse licence stated. The site calls the rates approximate and asks users to confirm with the local Assistant Town Planner | Manual lookup only; record rates by hand with date and source |
| IGR free document search (index of registered documents) | https://freesearchigrservice.maharashtra.gov.in/ | Search registered deeds by area and year | Form with **captcha**; year range limited to 2 years | Personal data (party names); do not collect | Not usable for automation |
| IGR paid e-Search | https://esearchigr.maharashtra.gov.in | Registered document search | Login and payment | Paid | Out of budget |
| IGR statistics PDFs | Linked from https://igrmaharashtra.gov.in/ (e.g. `/pdf/statistics/ConveyanceData FY2025-26.pdf`, `/pdf/statistics/IGR Maharashtra Data 1985-86 To 2025-26.pdf`) | Aggregate counts of conveyances, revenue, mortgages by year | Direct PDF download | No reuse licence stated | Context figures only; cite, do not redistribute |
| IGR data policy (Aug 2021) | https://igrmaharashtra.gov.in/pdf/IGR_DataPolicy_Detailed.pdf | Department's data policy | Public PDF | n/a | It plans paid data partnerships (it names monetising historical sale data with listing portals) and an open-data plan on data.gov.in; no open dataset found yet |
| NHB RESIDEX | https://residex.nhbonline.org.in/ | National Housing Bank house price index by city, quarterly; Maharashtra cities on the map | Web page with "Export Excel" buttons | No reuse licence stated on the page | City-level trend context; cite NHB |
| data.gov.in Housing Price Index of India | https://www.data.gov.in/catalog/housing-price-index-india | NITI Aayog HPI, major cities | Catalog page with download/API (data.gov.in API key needed for API) | Released under NDSAP; data.gov.in content is under the Government Open Data License - India | Stale (last updated 2015) |
| data.gov.in PMRDA Housing Lottery 2024 (anonymised) | https://www.data.gov.in/resource/pmrda-housing-lottery-accepted-tenements-anonymized-dataset-during-2024 | Pune region affordable-housing allotments | Catalog download | GODL-India | Not price data |

Notes:

- The data.gov.in licence page (`/government-open-data-license-india`) redirected to "page not found" and blocked automated fetches (HTTP 403) on 2026-12-07; the footer of its pages still states that content is licensed under the Government Open Data License - India. One data.gov.in page also displayed a "sandbox environment" banner, so re-check before relying on it.
- No official per-property sale-price dataset for Pune is openly available. Registered transaction values sit behind IGR's captcha or paid search.
