# Free pricing provider setup for Sarathi

## Current access decision

No verified free commercial API supplies all Indian train, bus, flight, hotel and attraction prices. Sarathi should show unavailable categories until authorized providers return dated quotes. Existing Google Maps keys provide places and routes, not bookable prices.

The [Amadeus developer portal](https://developers.amadeus.com/) states that its self-service portal was decommissioned on July 17. Do not follow old free-tier Amadeus registration guides.

## RailRadar for local, noncommercial evaluation

The [free plan](https://railradar.in/pricing) is marked noncommercial. It lists 500 requests per month and 30 per minute. The [quickstart](https://railradar.in/docs/quickstart) shows how to create an account and activate a key, though its example quota headers differ from the pricing page. Confirm the account's actual limits. [Train fares](https://railradar.in/docs/train-fare) are third-party aggregates and nonauthoritative.

1. Open the [RailRadar quickstart](https://railradar.in/docs/quickstart), sign up with Google or email, and activate API access in its dashboard. The provider may ask for a mobile number. Complete that step yourself.
2. Copy the API key into `server/.env` as `RAILRADAR_API_KEY=...` for local development. This file is ignored by Git. Do not place the key in `client/.env`, a `REACT_APP_` variable, a URL, chat, a screenshot, or a commit.
3. Keep the adapter disabled for public deployment until you have commercial permission. Check the dashboard quota and the provider's terms before each test campaign.
4. Report only whether the key is configured and whether the provider responds. Never send the key in chat.

## Flight provider application

[Skyscanner Flights Live Prices](https://developers.skyscanner.net/docs/flights-live-prices/quick-start) fetches current airline and travel-agent prices and supports booking redirects. [Access requires a partnership application](https://developers.skyscanner.net/docs/getting-started/authentication). Its public documentation does not establish a free commercial quota. Apply through the official partner form and review the offered terms before enabling requests. The [usage guidelines](https://developers.skyscanner.net/docs/getting-started/usage-guidelines) require user-initiated searches with exact travel dates and expect booking-link traffic.

No Skyscanner key should be added to Sarathi until partnership rights and cost limits are known. Their flight prices can change, and selected itineraries require [price refresh](https://developers.skyscanner.net/docs/flights-live-prices/refresh-prices).

## Hotel and attraction provider application

[Booking.com Demand API prerequisites](https://developers.booking.com/demand/docs/getting-started/prerequisites) require Managed Affiliate Partner status, a signed agreement, a Partner Centre account, an API key and an affiliate ID. Its [accommodation API](https://developers.booking.com/demand/docs/accommodations/about-accommodation) supports room availability. Its [attraction search](https://developers.booking.com/demand/docs/attractions/about-attractions) supports price, availability and redirects. Public self-service free quotas and commercial fees have not been established. Apply through Booking.com and review the contract before configuring the key.

## Bus and official rail access

[AbhiBus BusBiz](https://busbiz.abhibus.com/about-busbiz) offers a free agent portal with live seats and fares, but that does not grant Sarathi consumer API rights. Request its API and redirect terms from the partner team. IRCTC reserved-rail API access is governed by its [service-provider policy](https://contents.irctc.co.in/en/B2C_PSP_Policy_other_than_Startup_MSME.pdf). No open free commercial API was verified.

## Local key handling

Run providers only from the backend. Use `server/.env` for local keys, set the same variable names in Render only after release approval, and restrict provider keys to the required APIs and origins where the provider supports it. Set a low request quota and billing alert in each provider dashboard. Check `git status` and the staged diff for `.env` files before a future commit. Revoke a key in its provider dashboard if exposed.

The current provider registry has no registered production adapter. Registration, agreements and actual sample responses are prerequisites to enabling live prices. No paid plan or deployment is authorized by this guide.
