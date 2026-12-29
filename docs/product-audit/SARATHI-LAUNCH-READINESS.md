# Sarathi launch readiness

**Decision: NO-GO until direct production release checks and controlled live journeys pass.** The user chose the existing GitHub `main`, Vercel frontend, Render backend and Atlas database, with no separate staging service. No production data migration is planned.

## Recorded production baseline

- GitHub `main` and Vercel production source commit: `53d0123131da4ea5414384cc31c85f71f0b5972f`.
- Vercel production deployment: `dpl_5uH9w6YZ7fEMWNekYsT9R9SYpDUa` at `https://sarathi-xi.vercel.app/`.
- Render backend deployed commit: `beb88009eae869e0246318bf37a1a77876a86963`, successful deployment `dep-dclo6ess728c73fm0q6g`, at `https://sarathi-backend-7u0y.onrender.com`.
- Render currently tracks `develop/production-readiness` with automatic deployment. Switching it to `main` is a production configuration change and must be coordinated before pushing. A push to `main` alone updates the frontend but leaves the backend on the old branch.

| Gate | Local state | Live acceptance |
|---|---|---|
| Discovery and media | Tourist filtering and key-safe photo URLs have synthetic tests | Real city samples with correct Place IDs, locations, ratings and photos; no service businesses in attraction lists |
| Itinerary | Travel/opening/lunch scheduling has synthetic tests | Real route times, opening hours, dates and every unscheduled-stop explanation reviewed |
| Budget | Shared deterministic estimator has unit tests | Actual city pairs and group sizes reconciled; estimates clearly labeled, alternatives correctly recalculated |
| Temple research | Place ID resolution and citation guard implemented | Famous and obscure temples, same-name cases and source support reviewed |
| Chat | Multi-turn trip actions implemented | Complete conversation and saved journey retained after re-login |
| Persistence | Existing CRUD, profile and Saved integration reviewed locally | Disposable-account create/reopen/edit/delete and two-account ownership checks |
| Security and operations | Photo proxy, request limits and code scan completed locally | Environment names/targets, provider restrictions, logs, backup and rollback ready |
| UI | Shared visual polish and truthful empty states in source | Authenticated mobile/tablet/desktop screenshots, keyboard, errors and loading states |

## Direct release sequence

1. Verify the complete intended diff, tracked/untracked files and ignored `.env` files. Capture current Git `main` HEAD, Vercel deployment ID and Render deployment/commit ID. Check Atlas backup availability without changing records.
2. Verify production environment variable **presence and target** in dashboards, without printing values: `MONGO_URI`, `JWT_SECRET`, Google Places/Maps/OAuth keys, `REACT_APP_API_URL`, mail and research/AI provider keys. `OTP_HASH_SECRET` is optional because OTP hashing falls back to `JWT_SECRET`. Confirm the frontend API target is the intended Render origin, OAuth client IDs match, Maps key restrictions cover only intended origins/APIs, and provider quotas are acceptable. The photo proxy uses `PUBLIC_API_URL` when set, then Render's built-in `RENDER_EXTERNAL_URL`.
3. Run server/client tests, frontend build, static checks and dependency review. Commit only reviewed source/tests/docs. Push to `main` after local checks pass, then verify Render and Vercel independently deployed that exact commit. Stop if either service fails or serves an old commit.
4. Use a disposable account through the production UI with no existing user data. Perform bounded live-provider and authenticated browser tests; record actual outputs, viewport screenshots, response errors and timings. Use a second disposable account to test ownership. Do not delete or edit existing users' data.
5. On a critical regression, stop test traffic. Revert the release commit on `main` and verify both services return to the recorded baseline commit or an approved safe build. Restore database data only if a documented migration or write damaged it; no migration is in this release. Do not use a destructive database rollback for a frontend/API code regression.

## Local verification and unresolved gates

- Fresh install run: backend 83/83 tests; frontend 29/29 tests; frontend production build successful. Re-run after every final source change.
- Public baseline checks: frontend `/` returned HTTP 200; backend `/health` returned `{"status":"ok"}` and `/ready` returned `{"status":"ready","checks":{"database":"connected"}}`. These checks do not establish feature accuracy.
- SavedTrip schema now retains `image` and `budget` supplied by the save route, and the Saved view renders canonical `notes`. Geocoding no longer logs provider URLs or responses, and public geocoding/temple endpoints have bounded request limits. These corrections are local only.
- Server dependency audit after lockfile refresh and removal of unused Nodemailer: 0 reported vulnerabilities. The client now imports only `@firebase/app`, `@firebase/auth` and `@firebase/firestore`; `react-scripts` is a build-time dependency. A clean install passed the frontend tests and production build. `npm audit --omit=dev` reports **0 critical, 2 high**, both on Firestore's Node-only `@grpc/grpc-js` dependency. The full install reports 43 advisories, including a critical `websocket-driver` advisory inherited from the development server. Firebase 13 requires Node 24.12 and would be an unvalidated major upgrade. Residual advisories require ongoing review but the critical issue is absent from the production dependency set.
- Dashboard inspection confirmed Render environment variable names for MongoDB, JWT, Google providers, mail and AI providers, and Vercel names for API URL, Google client and Maps key. Secret values, API target contents, OAuth origin restrictions, quotas and Atlas backup status were not verified.
- No disposable account or second account is ready. Provider response accuracy, signed-in journeys, account isolation, session expiry and authenticated screenshots remain unverified.
- The repository tracks `server/node_modules`. Local `npm ci` altered thousands of those tracked files. They are excluded from the intended source commit and must not be staged accidentally.

**Current blockers for launch approval:** missing disposable accounts, unverified provider accuracy and authenticated responsive journeys. Production deployment is authorized for controlled validation, but a public GO recommendation requires the live acceptance evidence.
