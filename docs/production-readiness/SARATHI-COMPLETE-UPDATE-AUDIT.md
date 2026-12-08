# SARATHI — Complete Feature Update Audit and Git Push Readiness

Date: 8 December 2026  
Scope: read-only repository, test, security, and Git audit. No application code, dependency, environment, production data, remote, branch, commit, or deployment was changed.

## Executive summary

Sarathi is a React 18 / Express 5 / Mongoose application with authentication, trip planning, saved trips, itinerary generation, Google Places/Maps integrations, temple discovery, AI chat, and profile flows. The develop/production-readiness branch contains a substantial security/UI hardening history and an additional unstaged Sarathi 2.0 research/budget implementation.

The current unstaged implementation adds source-normalized research, Tavily/Brave adapters, a Wikipedia primary-knowledge adapter, bounded web fetching, deterministic budget calculations, authenticated research endpoints, and additive integration into chat, Temple chat, and Trip Planner. These are real code paths and their local contract tests pass. They are not validated against live providers, MongoDB, Google OAuth, staging configuration, or production traffic.

Recommendation: SAFE TO PUSH TO A DEVELOPMENT BRANCH ONLY, after intentional file review, GitHub authentication repair, and another full build/test run. It is not safe to represent this work as production-ready or push directly toward production.

## Repository and Git evidence

- Branch: develop/production-readiness.
- Upstream: origin/develop/production-readiness.
- Remote: https://github.com/manthri-kumar/Sarathi.git.
- HEAD: adede29, feat: improve Sarathi security, UI and production readiness.
- After a sandbox permission failure, a narrowly scoped elevated git fetch --prune origin completed successfully. Remote freshness is now verified: the branch is 0 commits ahead and 0 behind origin/develop/production-readiness.
- No merge-conflict paths are reported. Nothing is staged.
- Current working tree: nine modified tracked files plus the new research/budget implementation and documentation listed below.
- The prior committed change set 9c67c02 contains the A01/A02 security work, recovery controls, trip ownership/persistence, responsive UI corrections, tests, and browser screenshots. Commit adede29 also contains a committed terminal-help-like artifact named “ecurity, UI and production readiness”; it should be reviewed separately but was not changed here.

Current tracked modifications:
- client/src/components/ChatPanel/ChatPanel.jsx
- client/src/pages/TripPlanner.jsx
- docs/production-readiness/full-stack-implementation-report.md
- server/controllers/templeController.js
- server/routes/chat.js
- server/routes/templeRoutes.js
- server/routes/tripPlanner.js
- server/server.js
- server/services/BudgetService.js

Current untracked additions:
- .env.example
- docs/production-readiness/sarathi-2-architecture-audit.md
- docs/production-readiness/sarathi-2-phase-b.md
- docs/production-readiness/sarathi-2-phase-c.md
- docs/production-readiness/sarathi-2-phase-d-integration.md
- server/controllers/researchController.js
- server/routes/researchRoutes.js
- server/services/budget/BudgetCalculationService.js
- server/services/research/
- server/services/researchService.js
- server/tests/budgetCalculation.test.js
- server/tests/researchContracts.test.js
- server/tests/researchController.test.js
- server/tests/researchProviders.test.js
- server/tests/templeRoutes.test.js
- this report

.gitignore excludes .env, server/.env, client/.env, node_modules, build/dist, and logs. No tracked environment file or private-key filename was found. A limited secret-pattern scan found no hard-coded Google, GitHub, MongoDB, OpenAI-style, or PEM-key literal in the reviewed application/documentation scope.

## Feature inventory

| Feature | Classification | Evidence and limitation |
|---|---|---|
| Landing/authentication UI | Implemented and locally verified | App routing and AuthPage exist; targeted frontend route tests pass. Real browser OAuth remains staging work. |
| Password signup/login | Implemented, not fully verified | authRoutes and authController implement both paths; live Mongo/password round trip was not run. |
| Google OAuth | Implemented, not fully verified | googleIdentityService verifies ID tokens; googleAccountService binds googleSub. Tests cover invalid claims/conflicts; real GIS popup, origins, certificates, and staging accounts remain unverified. |
| OTP and password recovery | Partially implemented | Attempt limits, reset records, TTL declarations, and Mongo-backed recovery limiter exist. Live atomic concurrency and delivery-provider tests remain. |
| JWT sessions/logout | Implemented, not fully verified | HS256 issuance includes session version and middleware checks it. Server-side logout revocation and legacy-token exposure remain open. |
| Dashboard, Explore, places, food, and Maps | Implemented, not fully verified | Pages/controllers/components exist and responsive screenshots were captured with synthetic state. Live quotas, location permissions, Place IDs, and provider failures remain unverified. |
| Temple Explorer/details | Implemented, not fully verified | Routes and detail tabs exist; authenticated research endpoint is additive. Legacy POST /api/temples/chat is now protected by the existing bearer-token middleware; live OAuth/provider behavior remains unverified. |
| AI chatbot | Implemented, not fully verified | Chat ownership is protected; research-shaped questions use evidence-backed research with fallback. Live model output, quota, injection, and multilingual behavior remain unverified. |
| Primary knowledge agent | Implemented locally | primaryKnowledgeAgent wraps existing Wikipedia data and labels historical/reference evidence. No live Wikipedia request was made. |
| Web research agent | Implemented locally | Tavily/Brave adapters, bounded concurrency, source fetch, deduplication, and snippet rejection exist. No live web provider call was made. |
| Research orchestrator | Implemented locally | Runs primary research, quality checks, web fallback, and partial/unavailable states. It is not a distributed autonomous multi-agent runtime. |
| Source validation/citations | Partially implemented | HTTPS normalization, source IDs, claims, excerpts, and optional source markers exist. Citation truth/freshness needs staging/provider verification. |
| Budget Trip Planner | Partially implemented | Deterministic classification and /api/trip-planner/plan exist; legacy generation remains primary. Live fare/accommodation data and optimization alternatives are incomplete. |
| Trip Planner | Implemented, not fully verified | Existing generation plus optional authenticated research integration. Persistence and provider behavior need staging. |
| Day Planner/itinerary | Implemented, not fully verified | Stop-retention and schedule tests exist. Real route feasibility and travel-time accuracy remain open. |
| My Trips/Saved trips | Implemented, not fully verified | Owner filters exist in triproutes and savedRoutes. Live two-user persistence/edit/delete/reload remains open. |
| Profile | Partially implemented | Profile page and user model exist; persistence and session behavior need staging. |
| Notifications/inbox | Partially implemented | Frontend hooks/components exist; complete backend contract/end-to-end verification was not found. |
| Localization | Partially implemented | i18next setup exists; translation coverage and persistence were not verified. |
| Deployment/operations | Not fully verified | Vercel/Render architecture is documented, but monitoring, backup, rollback, staging isolation, and cost evidence are outstanding. |

## AI and multi-agent implementation status

Implemented locally:
- Primary knowledge research agent.
- Web research agent.
- Research orchestrator.
- Source normalization, stable IDs, claim references, deduplication, and unavailable states.
- Wikipedia-first fallback to Tavily or Brave when configured.
- Temple and Trip Planner research endpoints.
- Price classifications: live, published, estimated, unavailable.
- Deterministic budget aggregation.

Partial or missing:
- Source truth/freshness against live providers.
- Real multi-agent planner/critic/verifier roles, job queue, durable research cache, and tool-calling policy engine.
- Budget optimization with validated alternatives.
- Real fare, availability, opening-hours, and Google Place identity verification.
- Adversarial live model and retrieved-content evaluation.

## Security review

Verified controls:
- Server-side Google ID-token verification, stable googleSub binding, and conflict handling.
- Unique partial googleSub index declaration at server/models/User.js:31.
- Password-reset TTL declaration and atomic token claim.
- Recovery rate limiting through Mongo-backed counters.
- Chat, trip, and saved ownership derived from verified JWT identity.
- Server-side provider keys and no key return in research responses.
- HTTPS/private-address checks and no promotion of unfetched snippets.
- Research prompt boundary forbidding invented facts.

Open findings:
- High/release blocker: live Mongo index creation, duplicate preflight, recovery concurrency, and two-user isolation are unverified.
- Resolved locally: the legacy Temple chat route now runs the existing authentication middleware before its controller. The endpoint is stateless and has no user-id ownership input, but it invokes provider-backed AI/research work, so unauthenticated abuse was an avoidable cost/security exposure. Live rate-limit and provider-abuse behavior still need staging verification.
- Medium: legacy JWTs without session version or jti remain compatible; coordinated invalidation policy is still required.
- Medium: server.js mounts broad CORS; staging must verify allowed origins and credentials policy.
- Medium: no complete global API rate-limit policy was verified beyond recovery endpoints.
- Medium: SSRF defenses require staging validation for DNS rebinding, proxy behavior, IPv6, redirects, and egress.
- Medium: AI output is prompt-constrained but not fully schema-validated across every response path.

No secret literal was found by the limited scan. This is not a substitute for CI secret scanning.

## Test and build results

| Check | Result | Evidence |
|---|---|---|
| Backend Node tests | PASS — 47/47 | Executed all server/tests/*.test.js on 8 Dec 2026, including Temple chat route-guard tests. |
| Backend syntax | PASS — 0 failures | node --check over server JS excluding node_modules. |
| Frontend targeted/complete Jest suite | PASS — 12/12 | App.test.js is the only frontend test file; the complete available suite passed with the CRA Jest 27 resolver bridge. A fresh-cache discovery invocation stalled in the local command window, but direct complete test-file execution passed. |
| Frontend production build | Previously PASS; fresh audit rerun incomplete | Earlier report records a successful build with GENERATE_SOURCEMAP=false and a 4 GB Node heap. The documented fresh rerun reached “Creating an optimized production build...” but did not complete within the local command window. |
| Browser screenshots | Previously PASS with limitations | Existing report records 42 isolated Chrome screenshots at 375/768/1280/1920px using synthetic session state. |
| Lint | Not run | No dedicated lint script exists in client/package.json. |
| Live Mongo/API/provider tests | Not run | Requires explicitly isolated staging credentials/data. |

## GitHub permission review

The configured repository is manthri-kumar/Sarathi.git. gh auth status reports invalid tokens for both configured identities: manthri-kumar is active but invalid, and Kumar-Manthri is inactive and invalid. The previous 403 push error is unresolved. Current write permission cannot be established here. No credentials were printed or changed.

The initial sandbox fetch failed because the sandbox identity had only read/execute access to .git/FETCH_HEAD. A scoped elevated fetch then completed, and the remote branch is confirmed current at 0/0 ahead/behind.

## Final push decision

**SAFE TO PUSH TO A DEVELOPMENT BRANCH ONLY — after review and authentication repair.**

This is conditional:
- Changes are unstaged and include a sizeable new research/budget surface.
- Backend and targeted frontend tests pass.
- No secrets were found by the limited scan and normal environment files are ignored.
- Real provider, MongoDB, OAuth, persistence, authorization, and deployment checks remain pending.
- GitHub authentication is invalid and remote freshness is unverified.
- The committed odd terminal-help artifact should be reviewed before release.

Do not push to production or claim production readiness.

## Safe next steps (commands not executed)

After resolving GitHub authentication with the repository owner’s account, without changing remotes or using another person’s credentials:

    git status --short --branch
    git diff -- client server docs/production-readiness/full-stack-implementation-report.md
    git diff --stat
    git ls-files --others --exclude-standard
    git diff --cached --check
    git add <reviewed-application-files> <reviewed-documentation-files>
    git diff --cached --name-status
    git diff --cached --check
    git commit -m "feat: add evidence-backed research and budget foundations"
    git push -u origin develop/production-readiness

Before staging, rerun the backend suite, targeted frontend suite, and production build in CI or a sufficiently long local window. Obtain isolated staging evidence for Google OAuth, Mongo indexes/concurrency, provider failures, two-user isolation, and complete trip/chat journeys.

## Final answer

Actually updated: authentication/session security, recovery controls, chat/trip ownership, itinerary safeguards, responsive UI/accessibility, source-normalized research, Tavily/Brave/Wikipedia adapters, bounded fetching, deterministic budget calculations, authenticated research endpoints, additive chat/Temple/Trip Planner integration, the Temple chat authentication guard, and the Wikipedia temple-identity mismatch guard.

Still pending: live Google OAuth and Mongo verification, production index rollout, legacy-session policy, Temple chat abuse/rate-limit verification, global abuse controls, provider/model correctness, real fare/place validation, full persistence journeys, staging operations, and deployment of the latest local correction.

Can the current changes be safely pushed? **Not immediately and not to production.** After intentional file review, a successful full build/test run, GitHub authentication repair, and staging gates, they are appropriate for a development branch review.

## Post-screenshot temple identity correction

The supplied screenshot showed a Guruvayur Sree Krishna Temple conversation returning unrelated Vilwadrinatha Temple history. The root cause was the Wikipedia resolver allowing a temple candidate to pass solely on broad locality/district overlap, even with zero meaningful name overlap. `server/services/wikipediaService.js` now requires the existing temple name-similarity threshold for temple candidates; locality can improve confidence but cannot establish identity by itself.

`server/tests/wikipediaIdentity.test.js` reproduces and prevents the regression with mocked Wikipedia responses. The full backend suite now passes **49/49**. A live Wikipedia lookup was attempted but DNS access to `en.wikipedia.org` was unavailable in this environment, so production source resolution remains staging-dependent. The correction is currently local and must be committed, pushed, and redeployed before the browser behavior changes.

