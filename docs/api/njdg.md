# NJDG (National Judicial Data Grid)

Read on 2026-12-07 from https://njdg.ecourts.gov.in/njdg_v3/ (district courts) and https://ecourts.gov.in/ecourts_home/ (which also links the high court grid at https://njdg.ecourts.gov.in/hcnjdg_v2/).

| Field | Value |
|---|---|
| Operator | eCommittee, Supreme Court of India (site by NIC) |
| Website | https://njdg.ecourts.gov.in/njdg_v3/ |
| Docs / API | None published; no open-data download found on the page |
| Registration / key | None |
| Auth | Public dashboards; drill-down case lists and searches show a captcha |
| Cost | Free |
| Integration readiness | **Unavailable as an API.** Link-out only. |

## What it shows

Aggregate pendency and disposal statistics, filterable by state, district, court complex and establishment: civil/criminal counts, age bands of pending cases (under 1 year to over 10 years), cases instituted and disposed in the last month, delay reasons, cases filed by women and senior citizens, and summary reports.

The page also has captcha-protected drill-downs (search by CNR, case number/year, and case lists with petitioner/respondent fields). These are human-only and duplicate the eCourts case search.

## Important limitation

**Aggregate statistics cannot identify any property's disputes.** NJDG counts cases by court, type and age; it has no property, survey-number or address dimension. A count of pending civil cases in Pune district says nothing about whether a particular flat or plot is under litigation. PropIntel may show NJDG figures only as district-level context (for example "civil cases pending in Pune district courts"), clearly labelled as such, and must never feed them into a property's legal-risk score.

## Terms (summary)

Content is owned by the eCommittee; the site links to terms, copyright and disclaimer pages. As with eCourts, the data is for reference, not legal evidence. No automated access route is offered, so values would have to be read manually and recorded with the date.
