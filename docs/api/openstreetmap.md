# OpenStreetMap: tiles and Nominatim geocoding

Read on 2026-12-07 from:

- Tile usage policy: https://operations.osmfoundation.org/policies/tiles/
- Nominatim usage policy: https://operations.osmfoundation.org/policies/nominatim/
- Nominatim search API: https://nominatim.org/release-docs/latest/api/Search/
- Copyright and licence: https://www.openstreetmap.org/copyright

| Field | Tiles (`osm-tiles`) | Geocoding (`nominatim`) |
|---|---|---|
| Operator | OpenStreetMap Foundation (OSMF) | OSMF (public instance) |
| Website | https://www.openstreetmap.org | https://nominatim.org |
| Endpoint | `https://tile.openstreetmap.org/{z}/{x}/{y}.png` | `https://nominatim.openstreetmap.org/search` |
| Registration / key | None | None |
| Auth | None; identification by User-Agent / Referer | None; identification by User-Agent or Referer (optional `email` parameter) |
| Cost | Free, best effort, no SLA | Free, best effort, no SLA |
| Data licence | ODbL (data); attribution required | ODbL; attribution required |
| Readiness | **Possible now** (already used by `src/components/shared/property-map.tsx`) | **Possible now**; one live call passed (below) |

## Tile usage policy (summary)

- Use exactly the HTTPS URL above; plain HTTP is not allowed. Keeping the URL configurable is recommended.
- Show "© OpenStreetMap contributors" linked to the copyright page, visibly on the map. Do not hide it behind toggles or off-screen.
- Send a distinct application identity. Library-default or browser-impersonating User-Agents may be blocked. Web pages must send a valid Referer and must not set a restrictive Referrer-Policy.
- Honour the server's cache headers; if a cache cannot, keep each tile at least 7 days.
- **No bulk downloading, prefetching or offline use**: only fetch tiles a user is actually viewing.
- OSMF may block heavy or harmful use without notice.

Live check (2026-12-07): one tile over Pune (`12/2898/1872`) returned HTTP 200 `image/png` with `cache-control: max-age=87819, stale-while-revalidate=604800`.

Current code check: `property-map.tsx` uses the HTTPS URL and the correct attribution text, with Leaflet's attribution control on. The attribution is styled grey (#52525b) on a dark background at 10 px; it is visible but low contrast, so the maps agent may want to lighten it so it is "clearly" displayed.

## Nominatim usage policy (summary)

- **Rate:** "an absolute maximum of 1 request per second" per application. Scripts that run for more than a day or on a schedule: 4 requests per minute.
- **Identify the app** with a valid User-Agent or Referer; stock HTTP-library User-Agents are rejected.
- **Cache results** on our side; repeating the same query can get a client classed as faulty.
- **No autocomplete** (no search-as-you-type), client or server side.
- **Bulk geocoding is discouraged.** Small one-off jobs only, single thread, single machine. Geocoding all ~930 listings in one go would count as bulk; geocode one property at a time on demand and cache.
- Show attribution (ODbL).
- Violations lead to bans; the service may be withdrawn and **the app must be able to switch it off at OSMF's request without a software update**. The `ENABLE_OSM` environment flag satisfies this as long as turning it off needs no code change.
- For larger needs: commercial providers or a self-hosted Nominatim.

### Search request

`GET https://nominatim.openstreetmap.org/search?q=<text>&format=jsonv2&limit=1&countrycodes=in`

Useful parameters: `q`, `format` (`jsonv2` default), `limit` (default 10, max 40), `countrycodes`, `viewbox` + `bounded=1` (to keep results inside Pune district), `addressdetails`, `accept-language`, `email` (optional contact, the API manual asks for one for larger volumes).

### Live test (2026-12-07)

Request: `q=Kharadi, Pune`, `format=jsonv2`, `limit=1`, `countrycodes=in`, User-Agent `PropIntel academic prototype`.
Result: HTTP 200, one match: suburb "Kharadi", lat 18.5512763, lon 73.9416575, with the licence string "Data © OpenStreetMap contributors, ODbL 1.0." in the response.

## Attribution for PropIntel

- Map: "© OpenStreetMap contributors" linked to https://www.openstreetmap.org/copyright (already present).
- Geocoded coordinates shown anywhere (property page, report): "Location from OpenStreetMap Nominatim, © OpenStreetMap contributors, ODbL".
