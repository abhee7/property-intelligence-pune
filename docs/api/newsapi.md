# NewsAPI

All facts below were read from the official pages on 2026-12-07. Summaries are in our own words.

| Field | Value |
|---|---|
| Provider | NewsAPI.org |
| Official website | https://newsapi.org |
| Docs | https://newsapi.org/docs (endpoints: https://newsapi.org/docs/endpoints/everything, authentication: https://newsapi.org/docs/authentication, errors: https://newsapi.org/docs/errors) |
| Registration | https://newsapi.org/register |
| Pricing | https://newsapi.org/pricing |
| Terms | https://newsapi.org/terms |
| Key required | Yes, one API key per account (`NEWS_API_KEY`) |
| Auth method | `X-Api-Key` header (recommended), or `Authorization` header, or `apiKey` query parameter. The docs advise a header so the key stays out of logs. |
| Cost | Developer plan: free. Paid plans start at USD 449/month (Business). |
| Integration readiness | **Needs key** (user must register). Development use only on the free plan. |

## Free (Developer) plan limits

| Limit | Value (from the pricing page) |
|---|---|
| Daily requests | "100 requests per day", no top-ups |
| Freshness | "Articles have a 24 hour delay" |
| History | "Search articles up to a month old" |
| Environment | Development and testing only; the pricing FAQ and terms say it cannot be used in staging or production, including internal use |
| Browser access | CORS is enabled for localhost only (irrelevant for us: calls are server-side) |
| Support / SLA | Basic support, no SLA |

Paid plans (for reference only; out of budget): Business USD 449/month (250,000 requests/month, 5-year history, real-time), Advanced USD 1,749/month, Enterprise on request.

## Endpoint we would use

`GET https://newsapi.org/v2/everything`

| Parameter | Notes |
|---|---|
| `q` | Keywords or phrase, max 500 characters, supports quotes, `+`, `-`, `AND`/`OR`/`NOT` |
| `searchIn` | `title`, `description`, `content` (comma-separated) |
| `domains`, `excludeDomains`, `sources` | `sources` max 20 |
| `from`, `to` | ISO 8601 date or datetime; on the free plan effectively the last month, minus the 24 h delay |
| `language` | ISO 639-1. Supported list: ar, de, en, es, fr, he, it, nl, no, pt, ru, sv, ud, zh. **Hindi (`hi`) and Marathi (`mr`) are not supported**, so use `en`. |
| `sortBy` | `relevancy`, `popularity`, `publishedAt` (default) |
| `pageSize` | default and max 100 |
| `page` | page number |

Response: `status`, `totalResults`, `articles[]` with `source{id,name}`, `author`, `title`, `description`, `url`, `urlToImage`, `publishedAt` (UTC), `content` (truncated to 200 characters).

`/v2/top-headlines` is **not useful for India**: the docs currently list only `us` as a `country` value.

Errors: HTTP 400 / 401 / 429 / 500 with codes such as `apiKeyMissing`, `apiKeyInvalid`, `apiKeyDisabled`, `apiKeyExhausted`, `rateLimited`, `parametersMissing`, `parameterInvalid`, `sourcesTooMany`, `unexpectedError`. Map `apiKeyExhausted` and `rateLimited` to `RATE_LIMITED`, 401 to `AUTH`.

## Data coverage

English-language web news from many outlets worldwide, including Indian national outlets. Expect thin results for locality-level Pune queries; combine locality name with "Pune" and project or developer names (never owner names, per the provider contract).

## Terms of use (summary)

- Free licence is for development only; using it outside a development environment revokes it and requires a paid plan.
- Do not republish copyrighted article content; show title, short description, source name and a link to the original.
- Do not remove or alter source or author attribution, or misrepresent where content came from.
- Do not build a competing news database or try to evade limits.
- Only one API key per person unless authorised.
- Terms do not explicitly cover caching; keep caching short and store only metadata (title, URL, source, date).

## What this means for PropIntel

- Fine for the local, academic prototype with a developer key. A publicly hosted deployment would need a paid plan, so the default news source for anything beyond local demos should be GDELT.
- Budget the 100 requests/day: cache each query for several hours, never call on page load for every property, and stop calling once `apiKeyExhausted` appears.
- Label results as delayed by up to 24 hours.
