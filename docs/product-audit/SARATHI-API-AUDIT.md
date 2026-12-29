# Sarathi API audit

**Status (2026-12-28):** Local implementation and partial synthetic tests. The [mounted endpoint inventory](../production-readiness/api-surface.md) is an older baseline; current router files are authoritative. Current `triproutes.js` includes PUT/DELETE, and research routes exist. No live provider keys or production logs were inspected. Provider-backed planner, research, chat, place, recommendation, food and photo routes now have fixed-window request limits; staging quota behavior still needs verification.

| Endpoint family | Frontend caller | Auth / dependencies | Request → response and failure concern | Local execution |
|---|---|---|---|---|
| `/api/auth/*` | AuthPage, GoogleSignInButton | OTP/JWT, Mongo, mail, Google ID token | Account inputs → token/user or error. Login and Google flow have synthetic tests. | Pass in node suite |
| GET `/api/places`, `/search`, `/details/:placeId` | Explore, place details | Public, Google Places/Geocode | Coordinates/city/ID → categorized lists/place. Invalid coordinates get 400; non-OK provider status gets 502. | Nearby endpoint mocked; provider not called |
| GET `/api/recommendations` | Dashboard RecommendedPlaces | Public, Google Places | Coordinates → ranked attractions. Type/radius filtering added; key fallback normalized. | Classifier tested; provider not called |
| POST `/api/day-planner/generate`, `/api/trip-planner/generate`, `/api/itinerary/optimize` | DayPlanner, TripPlanner, Itinerary | JWT, rate limit, Google Places/Distance Matrix | Planner inputs → schedule/cost. Route matrix requests are batched and places capped. Provider quota and live output need staged checks. | Schedule, budget and mocked endpoint tests |
| GET/POST `/api/temples/*` | TempleExplorer, TempleDetails, ChatPanel | Mixed; temple chat JWT, Google/Wikipedia/Groq/Gemini/search | Place ID/query/message → temple/detail/research/reply. Generic fallback was restricted. Current source validation incomplete. | Route/research unit tests only |
| `/api/chat*` | ChatPanel | JWT and Mongo session, Groq/Places/weather | Message/session → typed response. Review context ownership and prompt injection end to end. | Partial route tests |
| `/api/trips`, `/api/saved` | Itinerary, MyTrips, Saved | JWT, Mongo | Create/read/update/delete → persisted trips. The old caller/DTO mismatch appears repaired in current source; DB round trip is required to verify it. | Schema tests only |
| `/api/geocode/*`, `/api/food` | Navbar, Explore, FoodSection | Public, Google/Groq | Search/reverse/city → location/dishes. Validate quota, timeout, stale query behavior. | Not executed live |
| `/api/trip-planner/research`, `/plan` | TripPlanner, research flows | JWT, Wikipedia/Tavily/Brave/Groq | Question/budget → source/claim/cost contracts. HTTPS source and mixed currency tests pass locally. | Synthetic tests only |

**Provider findings:** Place and temple responses now use a server-side photo proxy so returned URLs omit the server Google key. The backend must set `PUBLIC_API_URL` to its HTTPS public base; otherwise photo URLs are withheld in production. `GOOGLE_API_KEY` and `GOOGLE_PLACES_KEY` remain inconsistently selected by older controllers. Do not infer provider success from HTTP 200 if the provider body reports a non-OK status. The Vercel connector identified the public frontend commit as `53d0123131da4ea5414384cc31c85f71f0b5972f`; the backend identity remains unverified.

**Coverage gap:** This is a grouped inventory; per-endpoint request/response schema, rate policy, error status and live result are not yet complete. The release gate requires a generated OpenAPI contract and staged HTTP contract run for every mounted endpoint.
