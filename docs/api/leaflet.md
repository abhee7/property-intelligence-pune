# Leaflet

Read on 2026-12-07 from https://leafletjs.com/ and https://github.com/Leaflet/Leaflet/blob/main/LICENSE.

| Field | Value |
|---|---|
| Name | Leaflet (JavaScript map library) |
| Website | https://leafletjs.com |
| Docs | https://leafletjs.com/reference.html |
| Registration / key | None (it is a library, not a service) |
| Licence | BSD 2-Clause; copyright Volodymyr Agafonkin and CloudMade |
| Cost | Free |
| Data coverage | None by itself; it draws whatever tile provider you point it at (we use OSM tiles) |
| Readiness | **In use now** (`leaflet` ^1.9.4 and `react-leaflet` ^5.0.0 in `package.json`) |

## Notes

- The home page announces Leaflet 2.0 beta 6 (dated 3 Dec 2026), with a migration guide from 1.x. It is a beta; stay on 1.9.x for the prototype.
- BSD 2-Clause allows use and redistribution, including commercially, as long as the copyright notice and licence text are kept with source or binary redistributions. Shipping it inside the bundled app is fine; the licence text travels in `node_modules/leaflet/LICENSE`.
- Leaflet's default attribution control shows a "Leaflet" prefix; keeping it is courteous but not required by the licence. The tile provider's attribution (OSM) **is** required, see [openstreetmap.md](openstreetmap.md).
- `property-map.tsx` loads `leaflet.css` and marker icons from the unpkg CDN at runtime. That works offline only if the CDN is reachable; importing `leaflet/dist/leaflet.css` and the icons from the installed package would remove that external dependency (optional, for the maps agent).
