# Twiggy Genie final assessment audit

Assessment date 26 December 2026. This is an engineering estimate using the supplied rubric. AccioJob determines the official result.

## Submission and deployment

| Resource | Public link |
| --- | --- |
| GitHub | [Public repository](https://github.com/manthri-kumar/twiggy-genie) |
| Vercel | [Twiggy Genie](https://frontend-alpha-rose-16.vercel.app) |
| Render | [Backend](https://twiggy-genie-k3lg.onrender.com) and [health](https://twiggy-genie-k3lg.onrender.com/api/health) |
| MCP | [Streamable HTTP endpoint](https://twiggy-genie-k3lg.onrender.com/mcp) |

The unauthenticated GitHub API returned 200 with `private=false` and a creation time of 2026-12-25 04:57 UTC. The frontend returned 200 without a login. This meets the displayed creation-date threshold of 21 December. The health endpoint reported a connected database. [Deployment evidence](evals/results/final-assessment-deployment.json) verified GitHub main, Render and Vercel at `d442b40ab7fdf268cc8fe25e0583cebc69298406`. The subsequent evidence-only commit can be checked with the deployment script.

## Estimated marks

| Requirement | Maximum marks | Estimated earned marks | Implementation status | Test evidence | Missing functionality |
| --- | ---: | ---: | --- | --- | --- |
| M1 Auth and profile | 10 | 9 | Fully implemented and verified | Production signup and login, isolated carts and orders, local preference and address tests | Browser session tokens are accessible to application JavaScript |
| M2 Commerce | 15 | 14 | Fully implemented and verified | All 120 restaurant and 3,000 dish IDs and returned fields matched via production MCP across six cities, checkout and lifecycle tests | Delivery times are estimates and fulfilment is simulated |
| M3 MCP | 20 | 19 | Fully implemented and verified | Official SDK client exercised eight tools, schema discovery, stale and cross-user confirmations and replay rejection | External clients must obtain human approval themselves |
| M4 Genie | 20 | 14 | Partially implemented | Fresh normal hybrid evaluation: 32/40 overall, streamed tool events and zero detected constraint violations | Provider/model failures and some ambiguous or unavailable requests still prevent a useful preview |
| M5 Guardrails | 15 | 14 | Fully implemented and verified for tested cases | Backend tests cover diet, allergens, budgets, high-value approval, expiry, concurrency and closed restaurants. All six flagged descriptions were excluded from production tool results | Catalogue allergen labels cannot establish medical safety. Free-text parsing has limited coverage |
| M6 Evaluation | 10 | 9 | Fully implemented and verified for 40 intents | Fresh normal hybrid 40-intent artifact with checkpointing, provider headers and measured latency | Eight task failures, one provider-blocked intent and provider billing unavailable |
| Engineering | 10 | 9 | Fully implemented and verified | TypeScript, lint, builds, 39 backend tests, 7 browser tests, public links and repository scan | Large frontend bundle warning and production credential restrictions cannot be independently verified |
| Mandatory total | 100 | **88** | Estimated | Evidence below | See limitations |

### Bonus marks

| Feature | Maximum marks used for estimate | Estimated earned marks | Status and evidence |
| --- | ---: | ---: | --- |
| Voice ordering | 6 | 5 | Browser capture and production journey verified; native microphone hardware was not exercised |
| Hinglish | 6 | 5 | Ten normal-provider conversations completed with Groq model fallback; no independent language-quality rubric is supplied |
| Group ordering | 6 | 6 | Production invite/join/item/checkout plus security regression coverage |
| Time-aware recommendations | 6 | 6 | Production endpoint and browser rendering verified |
| Weather-aware recommendations | 6 | 2 | Six-city Open-Meteo parsing and browser fallback verified; Render’s server-side weather request remains intermittently unavailable |
| Bonus total | 30 | **24** | Equal weighting is an estimate. The brief does not specify a split |

Estimated total **112/130**. Estimated mandatory marks are **88%** of 100 and verified bonus estimate is **24/30**. Streaming, tool traces, order history and tracking are good-to-have features and are documented separately.

The remaining 12 mandatory marks are an engineering estimate, not hidden-test facts: M1 loses 1 for browser-accessible session tokens; M2 loses 1 because fulfilment is simulated; M3 loses 1 because external assistants must obtain approval themselves; M4 loses 6 for provider/model failures and incomplete preview behavior in the fresh run; M5 loses 1 because catalogue allergen labels are not medical guarantees and free-text coverage is bounded; M6 loses 1 for eight failed tasks, one blocked intent and unavailable billing; Engineering loses 1 for the large frontend bundle warning and independently unverifiable production credential restrictions. The remaining 6 bonus marks reflect voice hardware/browser variability, normal-provider Hinglish quality not having a separate rubric, and weather provider availability on Render. The original brief does not define a more granular bonus split.

At the broad requirement-group level, six of seven groups have verified implementations for the tested scope, giving an estimated completion percentage of 85.7%. This count treats each group equally and does not imply every edge case passed. M4 remains partially verified. The marks above use the rubric weights.

## Mandatory requirements and evidence

### M1 Identity and profiles

Signup hashes passwords with bcrypt. Login issues signed, expiring JWTs. Bearer authentication checks the user on each request. Profiles support veg, Jain, eggetarian and nonveg, allergens, budget and saved addresses. The production browser test created an isolated account and logged in. Integration tests verify ownership of carts, conversations, addresses, confirmations and orders. The public evaluation endpoint creates an isolated user without a password.

### M2 Catalogue, cart and orders

The production MCP parity audit compared all 3,000 returned dishes and 120 restaurant IDs against the supplied local JSON, including the original dish values and restaurant fields exposed by the API. Each of the six cities returned 500 dishes across open and closed restaurants. The audit verified that no restaurant descriptions were returned. Seeding preserves the original IDs and the official files remain outside Git.

Search supports cuisine, price, rating, dietary, time and distance filters. ETA uses preparation time and distance-based travel. For normal users with confirmed pins, checkout can use a Google road estimate. Otherwise the deterministic calculation uses Haversine distance and configured speed. Closed restaurants cannot accept orders. Cart changes validate current prices and restrictions. Production checkout, tracking and cancellation passed. The lifecycle audit is linked below.

### M3 Remote MCP

The official SDK client connected over Streamable HTTP using fresh bearer tokens. It discovered and exercised `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order` and `cancel_order`. Successful responses have structured output schemas. The canonical IDs for menu, add and placement are now required in the input schemas. Local tests check expiry and high-value approval. Production checks rejected cross-user, stale and replayed confirmations. The evaluation endpoint returned exactly the token field.

Use `POST /api/eval/token` with a profile such as `{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}`. Send the returned token in the Authorization bearer header when connecting an MCP client to `/mcp`. The README includes a client example. Confirmation IDs expire after five minutes and are consumed transactionally. External assistants are responsible for obtaining the user’s approval before invoking placement.

### M4 Genie

Genie connects to the same authenticated MCP endpoint through the official client. It streams text and actual tool events. The model receives search and cart tools, while application-controlled approval invokes placement. Exact confirmation text or the selected preview triggers the approval path. A high-value order requires another approval. Cart changes invalidate existing previews.

The latest routing correction keeps evaluation users on the official catalogue for discovery prompts. A regression test covers the routing. The earlier live discovery change could otherwise route requests such as chicken biryani to a Google-only path unavailable to evaluation accounts. Live external discovery is read-only. It cannot add restaurants or dishes to the order cart.

The supplied prompts cover spicy vegetarian food without peanuts, Jain lunch, dinner for two, quantity edits, less-spicy swaps, usual meals, tracking, cancellation and ambiguous requests. The fresh production run covered the first 25 official intents on commit `c1ab1a1d89d1f4888c8097459baac0cb174b4a99`. Provider errors and model output can still cause incomplete replies. For ambiguous requests the model is instructed to ask one question, and the application supports clarification without placing an order.

The [separate requested conversation checks](evals/results/final-assessment-genie-flows.json) passed Jain lunch, quantity editing and the less-spicy swap. The spicy vegetarian request produced no preview. Dinner for two timed out after repeated search steps. Testing stopped at that provider failure. The usual meal, tracking, cancellation and ambiguous-request prompts were not reached in this supplemental run. Manual checkout and tracking were verified independently.

### M5 Safety

The shared commerce service validates the current profile, allergen labels, dietary category, quantity, current price, budget and availability during cart changes, preview and placement. The preview binds a random ID to the user, cart version, profile, limits and total. A transaction consumes it and inserts the order. Unique confirmation indexing prevents duplicate placement. High-value approval is separately recorded.

The official descriptions were scanned for instruction markers and six were flagged. The production comparison covered all restaurants, including those six. Their descriptions are excluded from the allowlisted MCP response. This verifies the data boundary for every flagged record. It does not establish that every possible natural-language attack has been tested against the LLM. Address changes require authenticated profile or address endpoints and invalidate old previews.

### M6 Evaluation

The official archive contains 40 intents. The runner submits real requests to Genie, inspects tool events and cart state, and confirms valid previews. It checkpoints results and records provider attempts. The scoring rules need manual review for language quality and do not independently assert every delivery ETA.

| Run | Success | Failed | Infrastructure blocked | Average tool calls | Average latency | Estimated cost |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| [Original](evals/results/latest.json) | 12/25, 48% | 13 | 12 | 0.92 | 9.06 s | US$0.00856 recorded usage estimate |
| [Fresh location release](evals/results/location-upgrade-fresh25.json) | 19/25, 76% | 6 | 5 | 4.00 | 26.19 s | Unavailable |
| [Targeted follow-up](evals/results/location-upgrade-followup.json) | 23/25, 92% | 2 | 0 | 3.52 | 26.69 s | Unavailable |
| [Fresh final audit](evals/results/final-audit-fresh25.json) | 22/25, 88% | 3 | 1 | 3.48 | 18.33 s | US$0.0410–0.0627 estimated recorded usage |
| [Forced deterministic fallback, all 40](evals/results/final-fallback40.json) | 37/40, 92.5% | 3 | 0 | measured in local production-equivalent tests | No LLM usage or cost |

The follow-up retains results across releases and models. It is not a clean single-configuration score. It recorded zero detected constraint violations across inspected state. Intent 5 requested ten items above its profile budget, and intent 15 requested a Delhi biryani absent from the official catalogue. Neither justified relaxing guardrails. The fresh run had four invalid-provider requests, one timeout and the missing preview for intent 15. Zero observed violations cannot establish safety for unobserved state. The mixed-provider cost is unavailable because failed and retried requests lack complete usage.

The final audit was a new single-release run with adaptive Groq model fallback. It recorded zero detected constraint violations, 24 completed intents and one provider-blocked intent. The completed-only success rate was 22/24 (91.7%). Intent 5 could not create the requested high-value preview within its profile budget. Intent 7 encountered an invalid provider request. Intent 15 offered alternatives without creating the required preview. All three remain failures in the headline score.

The forced provider-independent run exercised all 40 official intents with Groq disabled. It passed 37/40 with zero detected constraint violations. Intent 5 correctly returned alternatives instead of silently substituting Pune Paneer Biryani. Intents 15 and 29 correctly returned alternatives instead of inventing Delhi Chicken Biryani. This run used the authenticated MCP tools for constraints, search, cart and previews. It is a fallback verification result, not an LLM quality score. Three unseen natural-language requests passed through the same fallback path with real previews. Evidence is in [final-fallback40.json](evals/results/final-fallback40.json) and [final-fallback-unseen.json](evals/results/final-fallback-unseen.json).

The latest clean normal-provider run is [normal-hybrid40.json](evals/results/normal-hybrid40.json). It executed all 40 official intents against production with the hybrid Groq configuration, 32/40 overall success (80%), 39 completed, one provider-blocked intent, zero detected constraint violations, average 3 tool calls and 125.87 seconds latency. It is separate from the forced fallback result. The run observed Groq reset headers and switched to configured fallback models when the primary model entered cooldown. Failed intents were not rewritten or removed.

The normal-provider Hinglish artifact is [hinglish-normal10.json](evals/results/hinglish-normal10.json). All ten requests returned HTTP 200 without deterministic fallback; the hybrid provider used configured Groq models and the emergency Qwen model as rate limits changed. Responses included Hinglish text, but this is a capability check rather than a language-quality score because the rubric has no formal Hinglish metric.

Follow-up code review found that intents 5 and 15 also request dishes absent from their official service city. Pune has no Paneer Biryani records and Delhi has no Chicken Biryani records in the supplied catalogue. The correct behavior is to explain the unavailable item and offer retrieved alternatives, while keeping ordering blocked until the user chooses one. Automatically substituting a different dish would weaken catalogue truth. The agent now retries malformed provider 400 responses across configured models and caps repeated catalogue searches at three per turn with a total tool-call bound. These changes preserve MCP execution and cart guardrails. Groq quota was rate-limited during the follow-up, so these fixes were not re-scored live before deployment.

The latest deployed revision adds provider-independent deterministic recovery after an LLM failure. It extracts user constraints and quantity, calls `set_order_constraints`, searches the official catalogue through MCP, adds only a validated result, and creates a normal confirmation preview. If an exact dish is absent, it returns retrieved alternatives and asks before substitution. This recovery is generalized and does not inspect intent IDs or special-case evaluation text. It is observable as a `fallback_execution` event. Production deployment and MCP schema verification passed on commit `09564efd9e110dbdf782fc3af68bcbe7349d0961`.

Recorded usage was 192,598 input tokens, including 86,016 cached, and 14,533 output tokens. The cost range uses published [20B](https://console.groq.com/docs/model/openai/gpt-oss-20b), [120B](https://console.groq.com/docs/model/openai/gpt-oss-120b) and [Qwen](https://console.groq.com/docs/model/qwen/qwen3.8-27b) prices. Mixed-model intent usage is not split by request, so the estimate uses the lowest and highest observed model rates per intent. Unreported usage and actual billing are excluded. Recalculate with `node scripts/estimate-evaluation-cost.mjs evals/results/final-audit-fresh25.json`.

## Good-to-have and additional features

| Feature | Status | Evidence and limits |
| --- | --- | --- |
| Streaming and visible tool traces | Fully implemented and verified | Actual NDJSON and MCP events, browser and historical evaluation evidence |
| Preference memory and previous orders | Fully implemented and verified | Saved preferences, order history and tested reorder with current validation |
| Live simulated tracking | Fully implemented and verified | Timestamp-based stages and polling, see lifecycle evidence |
| Google Maps, GPS, autocomplete, draggable pin | Fully implemented and verified | [India location production checks](evals/results/india-location-verification.json) use real Google requests and controlled browser GPS coordinates |
| India-wide addresses | Fully implemented and verified | Saved unsupported locations remain separate from official service areas |
| Live Google Places discovery and photos | Fully implemented and verified | [Production UI checks](evals/results/final-assessment-ui.json) and [live discovery screenshot](docs/screenshots/audit-live-discovery.png) |
| Map, distance and routing | Fully implemented and verified | Map markers, road estimates and clearly labelled approximate fallback. Driving duration for external listings is not a delivery ETA |
| Food images and credits | Fully implemented and verified | [Credits layout checks](evals/results/credits-layout-verification.json) and licensed representative images |
| Collapsed filters, history and responsive layout | Fully implemented and verified | Seven browser tests and production checks at 375, 768, 1280 and 1920 pixels |
| Voice, shared group ordering, time and weather suggestions | Implemented and verified | Production browser/API checks, 47 backend regressions and six-city weather retrieval; browser voice support varies |
| Hinglish | Implemented and fallback-verified | Ten deterministic MCP-backed conversations passed; Groq language-quality run remains quota-blocked |

External Google listings are separate from the official orderable catalogue. Missing ratings, photos and hours remain unavailable. The application does not invent external menus, prices, allergens or delivery availability. Google server credentials stay on the backend. Google API billing and key restriction settings require separate account access to verify.

## Engineering and security

Root workspace checks passed TypeScript, ESLint and production builds. The backend passed 44 tests with MongoDB 7.0.14 and Chrome passed seven tests. The default MongoDB 8.3.16 test binary crashed on this Windows host. Set `MONGOMS_VERSION=7.0.14` to reproduce the successful backend run. The frontend build emits a nonblocking chunk-size warning. [Production MCP parity and safety checks](evals/results/final-assessment-production.json) passed nine checks. [Production browser checks](evals/results/final-assessment-ui.json) passed three checks with no page errors. The [live lifecycle check](evals/results/final-assessment-lifecycle.json) observed all five stages. Screenshots include [checkout](docs/screenshots/audit-checkout.png), [tracking](docs/screenshots/audit-tracking.png) and [live discovery](docs/screenshots/audit-live-discovery.png).

The [repository scan](evals/results/final-assessment-repository.json) found no matching Groq keys, Google keys, MongoDB credentials or private keys in locally available Git patch history. One MongoDB URI was a documented placeholder. No official dataset paths were found in Git history. Pattern matching cannot detect every possible secret. A database credential was previously shared in chat. Rotate it if it has not already been rotated and update the deployment securely.

The test scripts are `scripts/audit-assessment.mjs`, `scripts/audit-production-ui.mjs`, `scripts/audit-repository.mjs` and `scripts/audit-lifecycle.mjs`. They create isolated test accounts and simulated orders. The official data must be downloaded locally using the README setup steps.

The deployment audit compares GitHub main, Render health and the Vercel build revision using `node scripts/audit-deployment.mjs`. Set `REQUIRE_FRONTEND_COMMIT=1` to require the Vercel revision and `AUDIT_DEPLOYMENT_NO_WRITE=1` to avoid changing the saved evidence. The frontend exposes its build revision at [build info](https://frontend-alpha-rose-16.vercel.app/assets/build-info.json) when Vercel system environment variables are available.

## Remaining limitations and verdict

### Verification blocker resolution update

The Windows MongoDB test failure was reproduced as exit code `3221225477` with the default mongodb-memory-server binary. The suite now runs against the official MongoDB 7.0.14 Windows `mongod.exe` through `MONGOMS_SYSTEM_BINARY`, with all 47 backend tests passing. No production database is used by these tests.

Open-Meteo was independently queried and parsed for all six official cities: Bengaluru, Mumbai, Delhi, Hyderabad, Chennai and Pune. The recommendation service now validates coordinates, uses a 12-second bounded request, caches results for five minutes, and changes ranking only among already-compatible official catalogue dishes. Rain uses shorter preparation time; clear conditions use rating. The weather API remains non-authoritative for allergen, diet, budget and delivery availability.

Ten Hinglish requests were exercised through deterministic authenticated MCP recovery, covering vegetarian, Jain, allergen, budget, quantity, spice, multi-turn, preview, tracking and cancellation phrasing. Groq-backed language quality remains unmeasured because the last recorded quota was exhausted; no request was fabricated as a normal-provider result.

Group security regression now covers outsider isolation, participant allergen enforcement, host-only checkout and duplicate checkout rejection. Results are included in the 47/47 backend suite.

The application is publicly accessible and the latest normal hybrid evaluation passed 32/40 overall with zero detected constraint violations. Groq can return rate limits or timeouts; the run recorded those headers and model changes. Bonus features are verified through focused production and regression tests, with normal-provider Hinglish coverage recorded separately. The evaluator may award different marks. Keep the frontend and backend services active through the required assessment period.

**Verdict — READY WITH DOCUMENTED LIMITATIONS.** Mandatory commerce, MCP, safety, deterministic fallback and fresh 40-intent hybrid evaluation are verified. The normal run scored 32/40 with zero detected constraint violations. Three official requests conflict with the city catalogue, and provider/model availability can still affect language quality. No submission was made on the assessment portal.
