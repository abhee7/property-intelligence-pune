# GDELT DOC 2.0 API

Read on 2026-12-07. Sources: https://blog.gdeltproject.org/gdelt-doc-2-0-api-debuts/ (the official announcement, dated June 2017, which is still the main parameter reference), https://www.gdeltproject.org/about.html#termsofuse, and live responses from `https://api.gdeltproject.org/api/v2/doc/doc`.

| Field | Value |
|---|---|
| Provider | The GDELT Project |
| Official website | https://www.gdeltproject.org |
| Docs | https://blog.gdeltproject.org/gdelt-doc-2-0-api-debuts/ |
| Registration | None |
| Key required | No |
| Auth method | None |
| Cost | Free |
| Rate limit | Stated in the API's own 429 response: "Please limit requests to one every 5 seconds" |
| Integration readiness | **Possible now without credentials**, but our test calls were rate limited (see below). Status: pending test. |

## Request

`GET https://api.gdeltproject.org/api/v2/doc/doc?query=...&mode=artlist&format=json&maxrecords=...&timespan=...&sort=...`

| Parameter | Notes |
|---|---|
| `query` | Keywords, `"quoted phrases"`, `(a OR b)` (not nestable), `-exclusion`. Filters are **operators inside `query`**, not separate URL parameters: `sourcecountry:india` (FIPS code `IN` or name), `sourcelang:english` (or 3-letter code), `domain:`, `domainis:`, `theme:`, `near20:"a b"`, `repeat3:"word"`, `tone>5`. |
| `mode` | `artlist` for an article list (others: `artgallery`, timeline and tone modes) |
| `format` | `json` (also `html`, `csv`, `rss`, `jsonfeed`, `jsonp`) |
| `maxrecords` | Default 75, maximum 250 (artlist only) |
| `timespan` | e.g. `15min`, `24h`, `1d`, `2w`, `3m`. Default window is the last 3 months. |
| `startdatetime` / `enddatetime` | `YYYYMMDDHHMMSS`, must be within the last 3 months (per the 2017 announcement; may have changed) |
| `sort` | `DateDesc`, `DateAsc`, `ToneDesc`, `ToneAsc`, `HybridRel` (relevance) |

Artlist JSON returns `{ "articles": [ ... ] }`; each article carries a URL, title, seen date, domain, language and source country. We could not confirm the exact field names live because every test call was throttled (see below); confirm them on the first successful call.

## Live test results (2026-12-07)

| Attempt | Result |
|---|---|
| Local machine: `query="Pune" real estate sourcecountry:IN`, maxrecords 5, timespan 1w | HTTP 429, plain-text body asking for one request every 5 seconds |
| Local machine, a few minutes later: `"Pune" "real estate" sourcecountry:IN` | HTTP 429 again |
| Different network: `"Pune" "real estate" sourcecountry:IN` | Plain-text error "The specified phrase is too short." (a quoted single short word is rejected) |
| Different network: `pune "real estate" sourcecountry:india`, timespan 2w | HTTP 429 |
| Local machine, ~10 minutes after the first call: same query | HTTP 429, no `Retry-After` header, body is plain text |

Only these five requests were made. The endpoint is up, but it throttled even this low volume, so the integration must be built to degrade gracefully and the status stays "pending test" until a call returns articles.

Conclusions for the client:

1. **Space requests at least 5 s apart** (`minIntervalMs: 5000` or more), not just the generic retry spacing.
2. A 429 has **no `Retry-After`** and its body is **plain text, not JSON**. Retrying quickly makes it worse; use at most one retry after 5+ s, then report `RATE_LIMITED`.
3. Query errors can come back as **plain text**, so parse defensively: if the body does not start with `{`, treat it as an error message (`PARSE`/`ERROR`) rather than crashing.
4. Do not wrap single short words in quotes (`"Pune"`); quote multi-word phrases only.
5. Cache results (e.g. 1–6 hours per query) and run searches on demand, not on every page load.

## Data coverage

Worldwide online news monitored by GDELT, machine-translated from 65 languages, with English search terms; searchable roughly over a rolling 3-month window. Good for locality, project and developer news in Indian English-language media; content is metadata and links only (no article body).

## Terms of use (summary)

GDELT datasets are offered free for academic, commercial and governmental use, including redistribution. Any use must cite the GDELT Project and link to https://www.gdeltproject.org. Article text itself belongs to the original publishers, so show titles and links only.

Attribution to show in the UI: "News discovery via the GDELT Project (gdeltproject.org)".
