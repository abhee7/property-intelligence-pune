# Data source manifest

Access dates are when the source was checked. "Stored" says whether a copy is kept in this repository. Nothing new was downloaded into `data/` on 2026-12-07; sources without a clear reuse licence are recorded here as URLs only.

## Files in this repository

| File | Publisher | Original URL | Access date | Licence / access conditions | Stored |
|---|---|---|---|---|---|
| `pune-real-estate/listings.csv` (930 listings, 194,201 bytes) | Shubham Sharma on Kaggle (`shubham001official`) | https://www.kaggle.com/datasets/shubham001official/pune-real-estate-listings-dataset | Originally downloaded 2026-10-23 (file date); licence checked 2026-12-07 | Apache 2.0 as declared on Kaggle (v1, updated 2026-04-07). Data was scraped from listing websites; asking prices, not sale prices. Credit the creator. | Yes |
| `seed/court-cases.json`, `seed/gov-records.json`, `seed/newspaper-articles.json`, `seed/seed-data.json` | PropIntel project (generated) | n/a | n/a | Synthetic demo data; must be labelled DEMO DATA, never shown as live | Yes |

## External sources (recorded, not stored)

| Source | Publisher | URL | Access date | Licence / access conditions |
|---|---|---|---|---|
| GDELT DOC 2.0 API (news metadata) | The GDELT Project | https://api.gdeltproject.org/api/v2/doc/doc | 2026-12-07 | Free, unrestricted use with citation and link to gdeltproject.org; one request per 5 s |
| NewsAPI `/v2/everything` | NewsAPI.org | https://newsapi.org/v2/everything | 2026-12-07 | API key; free Developer plan is development-only, 100 requests/day; no republishing of article content |
| OpenStreetMap tiles | OpenStreetMap Foundation | https://tile.openstreetmap.org/{z}/{x}/{y}.png | 2026-12-07 | ODbL data; attribution required; no bulk, prefetch or offline use |
| Nominatim geocoding | OpenStreetMap Foundation | https://nominatim.openstreetmap.org/search | 2026-12-07 | ODbL; max 1 request/s; cache; no autocomplete or bulk |
| Mahabhumi digitally signed 7/12, 8A, property card | Settlement Commissioner and Director of Land Records, Maharashtra | https://digitalsatbara.mahabhumi.gov.in/DSLR | 2026-12-07 | Login, captcha, prepaid fee; personal records; do not store |
| Mahabhumi Bhulekh view (7/12, 8A, property card) | Same | https://bhulekh.mahabhumi.gov.in/ | 2026-12-07 | Captcha and mobile number; not valid for legal use; no automated access |
| eCourts case status | eCommittee, Supreme Court of India (NIC) | https://services.ecourts.gov.in/ecourtindia_v6/ | 2026-12-07 | Captcha; reference only, not legal evidence |
| NJDG dashboards | eCommittee, Supreme Court of India (NIC) | https://njdg.ecourts.gov.in/njdg_v3/ | 2026-12-07 | Public aggregate statistics; no API; cannot identify a property's disputes |
| eCourtsIndia partner API | eCourtsIndia | https://webapi.ecourtsindia.com | 2026-12-07 | Commercial; billed per call; Bearer token |
| IGR eASR ready reckoner rates | Department of Registration and Stamps, Maharashtra | https://easr.igrmaharashtra.gov.in/ and https://igreval.maharashtra.gov.in/eASR2.0/ | 2026-12-07 | Interactive form only, no bulk download, no reuse licence stated; rates are indicative |
| IGR statistics PDFs (conveyances, revenue by year) | Department of Registration and Stamps, Maharashtra | https://igrmaharashtra.gov.in/ (Statistics links under `/pdf/statistics/`) | 2026-12-07 | Public PDFs, no reuse licence stated; cite, do not redistribute |
| IGR free document search | Department of Registration and Stamps, Maharashtra | https://freesearchigrservice.maharashtra.gov.in/ | 2026-12-07 | Captcha; contains personal data; do not collect |
| NHB RESIDEX house price index | National Housing Bank | https://residex.nhbonline.org.in/ | 2026-12-07 | Web export to Excel; no reuse licence stated; cite NHB |
| Housing Price Index of India | NITI Aayog via data.gov.in | https://www.data.gov.in/catalog/housing-price-index-india | 2026-12-07 | NDSAP / Government Open Data License - India; last updated 2015 |
| Kaggle `rohanchatse/pune-house-prices` | Kaggle user rohanchatse | https://www.kaggle.com/datasets/rohanchatse/pune-house-prices | 2026-12-07 | CC0 (declared); candidate second listings source, not downloaded |
| Kaggle `kunal15cr/pune-resale-housing-price` | Kaggle user kunal15cr | https://www.kaggle.com/datasets/kunal15cr/pune-resale-housing-price | 2026-12-07 | Apache 2.0 (declared); not downloaded |

To add a CC0 or Apache 2.0 Kaggle dataset later, put the untouched download in `raw/<kaggle-ref>/`, add a row in the first table, and keep its licence file with it.
