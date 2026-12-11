# Mahabhumi / Bhumi Abhilekh (Maharashtra land records)

Read on 2026-12-07. Operator: Settlement Commissioner and Director of Land Records, Revenue Department, Government of Maharashtra.

| Field | Value |
|---|---|
| Official websites | https://mahabhumi.gov.in (redirects to https://mahabhumi.gov.in/mahabhumilink), https://bhumiabhilekh.maharashtra.gov.in (listed as the "new portal") |
| Docs | No developer documentation published |
| Registration | Citizen login only, on the paid digitally-signed service (https://digitalsatbara.mahabhumi.gov.in/DSLR) |
| Key requirements | **No public or application-based API key exists.** `MAHABHUMI_API_KEY` / `MAHABHUMI_API_BASE_URL` in `.env.example` have no official counterpart today. |
| Free-plan limits | Free view-only services are captcha-protected web forms; no machine access |
| Pricing | Digitally signed extracts are prepaid from a wallet (SBI ePay / payment gateway); per-document fees are not listed on the landing page; deposits are non-refundable |
| Auth method | Username/password or mobile OTP, plus captcha (signed copies); captcha + mobile number (free view) |
| Integration readiness | **ACCESS REQUEST REQUIRED** (no API; portals need captcha, login or payment) |

## Services found

| Service | URL | Access | Notes |
|---|---|---|---|
| Digitally signed 7/12, 8A, property card, K-Prat, ferfar (mutation), e-records, digital maps | https://digitalsatbara.mahabhumi.gov.in/DSLR | Login (password or OTP), captcha, prepaid wallet | Legally valid copies. Daily maintenance 3–4 pm. |
| Bhulekh view (7/12, 8A, property card, K-Prat) | https://bhulekh.mahabhumi.gov.in/ | No login; mandatory captcha and mobile number | Disclaimer (Marathi) says the information cannot be used for government or legal purposes. |
| Mahabhumi Stack (Record of Rights, view only) | https://mahabhumi.gov.in/Mahabhumilink/LandStack/MahabhumiRedirect → https://mahalandstack.mahabhumi.gov.in/ | Free view | JavaScript app; contents not readable without a browser |
| e-Haq (rural mutation applications) | https://pdeigr.maharashtra.gov.in/frmLogin | Login | Citizen applications, not a data feed |
| e-PSIT (urban mutation / property card) | https://epsit.mahabhumi.gov.in/#/login | Login | Citizen applications |
| e-Mojni (survey/measurement requests) | https://emojni2.mahabhumi.gov.in/ | Login | |
| e-Sandesh (alerts on changes to a property) | https://notifyme.mahabhumi.gov.in/ | Registration | Notifications to the holder, not an API |
| Mahabhunakasha (cadastral maps) | https://mahabhunakasha.mahabhumi.gov.in/ | Browser only | Responded with a redirect loop to automated requests |
| New portal | https://bhumiabhilekh.maharashtra.gov.in/ | Could not fetch | TLS certificate could not be verified by either curl or Windows (2026-12-07). Do not disable certificate checks to reach it. |

Aaple Chawadi (mutation notices): no working official host found (`aaplechawadi.maharashtra.gov.in` and `aaplechawadi.mahabhumi.gov.in` did not resolve on 2026-12-07).

## API or institutional data access

- No API, open data set, data-sharing page or MoU process is published on the Mahabhumi pages we could read. The Mahabhumi link page warns that unauthorised copying, misuse or sale of the data will lead to legal action.
- Press coverage describes API-level integration between the Settlement Commissioner's systems and banks (for loan/mortgage checks), but no public onboarding route or specification was found. Treat it as government-to-institution only.
- **Route for an academic request:** write to the Office of the Settlement Commissioner and Director of Land Records, Pune (the Mahabhumi helpline listed on the site is 020-25712712; no email is listed). Ask for (a) sample or anonymised 7/12 records for research, or (b) written permission to use the free view service for a small, manual, consent-based sample. A request should come from the college (guide/HOD letterhead), state the purpose, the fields needed, and that no personal data will be published.

## Terms (summary)

- Free view output is informational only, not legally valid.
- Signed copies are for official use by the person who paid for them.
- Automated access is not offered; captchas and logins mark these as human-only services. Under the provider contract they stay `ACCESS_REQUEST_REQUIRED` and must not be scraped.

## What PropIntel can do now

- Read land facts from documents the user uploads (their own 7/12, 8A, property card), mark them "from uploaded document, not verified with Mahabhumi", and link the user to the official view and signed-copy services above.
- Show Mahabhumi status as `ACCESS_REQUEST_REQUIRED`, with this page's URLs.
