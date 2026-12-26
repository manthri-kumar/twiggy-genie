# Assessment requirement compliance

Historical evaluation results must not be represented as a fresh release score. The preserved mixed-provider result is 23/25 (92%), including all twelve original passes, with two catalogue/constraint failures. Original latest.json and checkpoint.json are unchanged.

| Requirement | Implementation and evidence | Status |
| --- | --- | --- |
| Official 120 restaurants, 3,000 dishes, 40 intents, six cities | Original dataset IDs retained; seed is idempotent; official files excluded from Git | Implemented; dataset tested locally |
| Signup/login/JWT and user isolation | Backend integration tests and production verification script | Completed and verified: backend tests + nine deployed REST/MCP checks |
| Preferences and dietary/allergen filtering | Shared domain and commerce checks, saved profile restrictions always apply | Completed and verified locally; live commerce checks passed |
| Discovery/menu/search/budget | REST browsing independent of temporary cart filters, saved preferences retained; filter reset and zero-state browser tests | Completed and verified locally; live commerce checks passed |
| Cart, current pricing, single restaurant, quantities | Shared commerce transactions; backend and browser tests | Completed and verified locally; live commerce checks passed |
| Preview/expiry/single-use/high-value confirmation | Existing transaction and confirmation tests plus preview invalidation on address changes | Completed and verified locally; live commerce checks passed |
| Place/track/cancel and user order isolation | Eight mandatory MCP tool contracts and browser checkout/cancellation | Completed and verified locally; live commerce checks passed |
| Authenticated Streamable HTTP remote MCP | Existing /mcp endpoint, typed input/output schemas and MCP Client tests | Completed and verified: typed local MCP client + nine deployed REST/MCP checks |
| Agent calls same MCP tools | Existing actual Groq agent, restrictions and explicit approvals; no replacement response simulation | Implemented; fresh provider availability measured separately |
| Evaluation token endpoint | Unchanged /api/eval/token; evaluation users avoid Google dependencies | Completed and verified locally; live commerce checks passed |
| At least 25 actual intent results | Preserved original run and separate mixed retry, 23/25 combined | Historical measured evidence; not fresh release score |
| Production frontend/backend and public repository | Existing submission URLs in README | Completed and verified: existing Vercel production release, live UI signup, connected Render health |
| Google location/nearby/routes | Places New, GPS/manual/pin selection, owned saved addresses, official restaurant markers, road/approximate ETA | Completed and verified: live Google geocoding, Google browser map and road route |
| Food photography and licensing | Commons per-file metadata validation, lazy cache, source/license credits, neutral failure handling | Partially completed: 34 individually licensed metadata entries; final live photo check pending |
| Order map and simulated timeline | Recorded destination routes and existing backend clock; no invented GPS | Completed and verified: local and production preview/checkout; legacy orders without a recorded pin explicitly show no route |
| Security/untrusted catalogue | Escaped search, catalogue treated as untrusted, dietary/budget/allergen checks stay server-side | Existing and new regression tests passed |
| Repository timing after brief unlock | Existing public repository retained; unlock timestamp was not supplied, so eligibility timing is not asserted | Implemented but not verified |
| Architecture and walkthrough preparation | ARCHITECTURE.md, README and docs/WALKTHROUGH.md updated | Completed and verified as documentation |
| Regression suite, builds, docs | 33 backend tests, five Chrome tests, typechecks/lint/builds passed | Completed and verified locally; live commerce checks passed |

Deployment and new provider measurements are appended to the verification report after actual execution. Optional group meals, voice input and Hinglish-specific guarantees are not claimed as completed.
