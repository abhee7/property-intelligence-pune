# API key setup

PropIntel works without any keys: GDELT news, OpenStreetMap maps and Nominatim geocoding need none. This page covers the optional keys and the government services that have no keys at all.

**Rules for every key**

- Put keys only in your local `.env` file. `.env` is listed in `.gitignore`; never commit it, never paste a key into chat, an issue, a screenshot or a document.
- Each team member uses their own key. If a key leaks, revoke or regenerate it on the provider's site.
- No step on this page asks for a password, and none should be shared with anyone.

## NewsAPI (free Developer plan)

The free plan allows 100 requests a day, articles are delayed by 24 hours, search goes back one month, and it is licensed for **development use only** (running the app on your own machine). A publicly hosted deployment would need a paid plan.

1. Open https://newsapi.org/register. If you already have an account, log in at https://newsapi.org/login instead.
2. Fill in your first name, email and a password of your choosing, select "I am an individual", read the terms, tick the box if you agree, and submit. Verify your email if asked.
3. After sign-up the key is displayed to you, and you can view it again at any time on your account page, https://newsapi.org/account (it requires you to be logged in). It is a long string of letters and numbers. (The public docs do not describe the account page layout; if the key is not visible there, use the "Get API key" link on https://newsapi.org/docs/get-started while logged in.)
4. Copy the key.
5. Open the `.env` file in the project root (create it from `.env.example` if it does not exist) and set:

   ```
   ENABLE_NEWSAPI=true
   NEWS_API_KEY=your-key-here
   ```

   No quotes or spaces are needed around the key.
6. Restart the dev server (stop `npm run dev` with Ctrl+C and start it again). Environment variables are only read at start-up.
7. Check the status on the Live API Integration Status page (`/integrations`). NewsAPI should move from "not configured" to "connected" once a real search succeeds.

If NewsAPI reports `apiKeyExhausted` or `rateLimited`, the daily 100 requests are used up; it resets the next day. GDELT keeps working meanwhile.

## eCourtsIndia (optional, billed)

This is a private, paid service. New accounts get ₹200 of free credit; after that each search costs about ₹0.60 and each case detail ₹1.50 (pay-as-you-go). Only set it up if the team accepts that cost.

1. Sign up at https://ecourtsindia.com (see https://ecourtsindia.com/api/docs and https://ecourtsindia.com/api/pricing).
2. Create an API token in the developer section of your account; it starts with `eci_live_`.
3. Add to `.env`: `ECOURTS_API_KEY=eci_live_...`. To switch billed searches off later without removing the key, set `ENABLE_ECOURTS=false`.
4. Restart the dev server.

## Government services: how credentials work

| Service | Credentials | How to get access |
|---|---|---|
| Mahabhumi / Bhumi Abhilekh (7/12, 8A, property card, mutations, maps) | **No API or developer key exists.** The free view needs a captcha; digitally signed copies need a personal citizen login and a prepaid wallet. | Institutional only. The college can write to the Office of the Settlement Commissioner and Director of Land Records, Pune (helpline 020-25712712, listed on https://mahabhumi.gov.in/mahabhumilink) asking for research access or sample data. Leave `ENABLE_MAHABHUMI=false` and the Mahabhumi key fields empty. |
| eCourts (services.ecourts.gov.in) | None; public but captcha-protected, no API | Search by hand on the portal or the eCourts Services mobile app. No application route for an API was found. |
| NJDG (njdg.ecourts.gov.in) | None; public dashboards | Read district-level statistics by hand. No API. |
| IGR Maharashtra (ready reckoner, registered documents) | Ready reckoner: none (public form). Free document search: captcha. e-Search: paid login. | Ready reckoner rates are looked up manually. For transaction data, the Inspector General of Registration, Pune, is the contact; the department's data policy describes paid data partnerships, not a free API. |
| data.gov.in | Free account gives an API key for its datasets | Register at https://data.gov.in if a specific dataset is needed; none is required for PropIntel today. |
