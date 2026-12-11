# Data folder

| Folder | What goes here | Committed? |
|---|---|---|
| `pune-real-estate/` | The Kaggle Pune listings used by the app (`listings.csv`) and its own README. Read by `npm run dataset:import` and `ml/`. Do not move or rename. | Yes |
| `seed/` | Seed JSON used by the app (sample court cases, government records, news articles). These are **demo data**, not live records. | Yes |
| `raw/` | Files exactly as downloaded from a public source, unmodified. One sub-folder per source. | Only if the licence allows redistribution |
| `processed/` | Cleaned or derived files made from `raw/` by a script, with the script named in [SOURCES.md](SOURCES.md). | Same rule as the source |
| `external/` | Reference material from third parties kept for context (for example official statistics) that must not be redistributed or modified. | Usually no; record the URL in SOURCES.md instead |

## Rules

1. Every file added here gets a row in [SOURCES.md](SOURCES.md): file or URL, publisher, original URL, access date, licence or access conditions.
2. Only download data that is public **and** licensed for reuse. For anything else (no licence stated, login, captcha, payment), record the URL and how to access it, and do not store a copy.
3. Never store private or personal records here: no real 7/12 extracts, sale deeds, court filings with party details, or owner names. Real scanned documents belong in the git-ignored `real-scans/` folder, never in `data/`.
4. Do not bypass captchas, logins or rate limits to obtain data.
5. Prices in `pune-real-estate/` are asking prices from listings, not registered sale prices.

Provider research behind these rules: [../docs/api/](../docs/api/).
