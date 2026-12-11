# Agent tasks: phase 2 (real external data)

The shared contract is [architecture/PROVIDER_CONTRACTS.md](architecture/PROVIDER_CONTRACTS.md). Each agent owns its own files, so no two agents edit the same file.

| # | Agent | Wave | Tasks | Owns |
|---|---|---|---|---|
| — | Architect (main) | all | Contracts, assigning work, review, integration, sidebar, report page, final tests and report | `docs/architecture/*`, `docs/AGENT_TASKS.md`, `src/components/shared/app-sidebar.tsx`, `src/app/(dashboard)/properties/[id]/report/**` |
| — | Audit (helper) | 1 | Audit the repository and write the roadmap | `docs/PROJECT_AUDIT.md`, `docs/IMPLEMENTATION_ROADMAP.md` |
| — | Foundation (helper) | 1 | `fetchExternal` (timeout, retry, spacing, cache), provider health, ProviderRun/ExternalCache tables, env flags, `/integrations` status page | `src/lib/external/**`, `src/lib/providers/**`, `prisma/schema.prisma`, `.env.example`, `src/app/api/integrations/**`, `src/app/(dashboard)/integrations/**` |
| 1 | API research and acquisition | 1 | Research official providers, record limits, terms, licences and sign-up routes; key setup guide; tracker; data source manifest | `docs/api/**`, `docs/API_KEY_SETUP.md`, `docs/API_INTEGRATION_TRACKER.md`, `data/**` |
| 2 | Land records and document AI | 2 | Mahabhumi access status, land facts derived from uploaded documents (marked unverified), Land Record Intelligence page | `src/providers/land-records/**`, `src/app/api/properties/[id]/land-records/**`, `src/app/(dashboard)/land-records/**` |
| 3 | Court and news intelligence | 2 | GDELT (no key) and NewsAPI clients, deduplication, filters, live/demo news; official court source information, gating of billed searches, court page | `src/providers/news/**`, `src/providers/courts/**`, `src/app/api/news/**`, `src/app/api/courts/**`, `src/app/api/properties/[id]/news/**`, `src/app/(dashboard)/news-intelligence/**`, `src/app/(dashboard)/court-cases/**` |
| 4 | Maps and property market | 2 | Nominatim geocoding (cached, 1 request/s, one property at a time), the OSM map, dataset-based market comparisons and price anomaly statistics, Market page | `src/providers/maps/**`, `src/providers/property-market/**`, `src/app/api/geo/**`, `src/app/api/market/**`, `src/app/(dashboard)/map/**`, `src/app/(dashboard)/market/**`, `src/components/shared/property-map.tsx` |
| 5 | ML and analytics | 1 | EDA, per-class metrics, an explicit anomaly field, model version and data hash, additions to the ML page | `ml/**`, `src/modules/ml/**`, `src/app/api/ml/**`, `src/app/(dashboard)/ml-models/**` |

Wave 2 starts once the foundation has landed, because agents 2 to 4 build on `fetchExternal` and the provider checks.
