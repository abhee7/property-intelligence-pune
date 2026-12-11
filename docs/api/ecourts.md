# eCourts (official) and eCourtsIndia (third-party partner API)

Read on 2026-12-07.

## 1. Official eCourts services (eCommittee, Supreme Court of India; run by NIC)

| Field | Value |
|---|---|
| Website | https://ecourts.gov.in/ecourts_home/ |
| District court services | https://services.ecourts.gov.in/ecourtindia_v6/ (case status, cause list, court orders) |
| High court services | https://hcservices.ecourts.gov.in/ |
| Judgment search | https://judgments.ecourts.gov.in/ |
| Docs / API | None published. The home page lists portals, a mobile app, SMS and NJDG, but no API, open data or researcher access route. |
| Registration / key | None for case search; there is no key to apply for |
| Auth | Captcha on case-status search (CNR form has a mandatory captcha with an audio option) |
| Cost | Free |
| Other channels | Mobile app "eCourts Services" (Android/iOS); SMS `ECOURTS <CNR>` to 9766899899 |
| Integration readiness | **ACCESS REQUEST REQUIRED / unavailable for machine use**: captcha-protected, no API |

Search options: by CNR, case or registration number, filing number, party name, advocate name, FIR and act (the page names CNR, registration number, party and advocate explicitly).

Terms (summary): information is for reference only and "not meant for legal evidence"; users must verify with court records; no liability for errors or delays. The terms page (https://ecourts.gov.in/ecourts_home/static/terms.php, last reviewed 2016) does not address automated access. Content is owned by the eCommittee. Because searches sit behind a captcha, automated querying would be circumvention and is out of scope.

What PropIntel can do: show official links so a reviewer can search by hand, and record what they find manually with the CNR.

## 2. eCourtsIndia partner API (already integrated)

| Field | Value |
|---|---|
| Provider | eCourtsIndia (private company, not a government service) |
| Website / docs | https://ecourtsindia.com/api/docs |
| Pricing | https://ecourtsindia.com/api/pricing |
| Base URL | `https://webapi.ecourtsindia.com` |
| Auth | `Authorization: Bearer <token>` (tokens start `eci_live_`); keep server-side |
| Free credit | ₹200 on signup, no card (per pricing page) |
| Billing | PAYG prepaid, minimum top-up ₹1,000 + 18% GST; or Enterprise ₹10,000 + GST/month |
| Rate limit | "up to 50,000 requests/day" |
| Integration readiness | **Code exists; billed.** Needs `ECOURTS_API_KEY`; gated by `ENABLE_ECOURTS` per the provider contract |

Prices used by PropIntel (PAYG / subscription, ₹ per call):

| Call | Path (first two are the ones our code calls) | PAYG | Subscription |
|---|---|---|---|
| Case search | `GET /api/partner/v2/search` | 0.60 | 0.20 |
| Case detail by CNR | `GET /api/partner/case/{cnr}` | 1.50 | 0.50 |
| Case refresh | `POST /case/{cnr}/refresh` | 0.15 | 0.05 |
| Order PDF | `GET /case/{cnr}/order/{file}` | 3.75 | 1.25 |
| Cause list search | `GET /causelist/search` | 3.00 | 1.00 |

Billing rules: failed requests are not charged; **searches that return no results are charged**; court structure and enum reference are free. The v1 search (`/api/partner/search`) is marked "deprecated soon"; our client already uses v2.

Coverage: case metadata it has collected from eCourts (district and high courts), searchable by party names; results are candidates, not proof that a case concerns a given property.

Budget note: with ₹0/month, the ₹200 signup credit covers roughly 330 searches or 130 case-detail calls on PAYG pricing, after which calls fail. Keep searches manual (a person clicks Search) as the code does now.

Privacy: searches by party name send a person's name to a third party. That is acceptable only when a reviewer chooses to run it for a property under review; never run it automatically for every owner.
