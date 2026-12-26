# Assessment requirement compliance

Historical evaluation results must not be represented as a fresh release score. The preserved mixed-provider result is 23/25 (92%), including all twelve original passes, with two catalogue/constraint failures. Original latest.json and checkpoint.json are unchanged.

| Requirement | Implementation and evidence | Status |
| --- | --- | --- |
| Official 120 restaurants, 3,000 dishes, 40 intents, six cities | Original dataset IDs retained; seed is idempotent; official files excluded from Git | Implemented; dataset tested locally |
| Signup/login/JWT and user isolation | Backend integration tests and production verification script | Verified locally; production recheck follows release |
| Preferences and dietary/allergen filtering | Shared domain and commerce checks, saved profile restrictions always apply | Verified locally |
| Discovery/menu/search/budget | REST browsing independent of temporary cart filters, saved preferences retained; filter reset and zero-state browser tests | Verified locally |
| Cart, current pricing, single restaurant, quantities | Shared commerce transactions; backend and browser tests | Verified locally |
| Preview/expiry/single-use/high-value confirmation | Existing transaction and confirmation tests plus preview invalidation on address changes | Verified locally |
| Place/track/cancel and user order isolation | Eight mandatory MCP tool contracts and browser checkout/cancellation | Verified locally |
| Authenticated Streamable HTTP remote MCP | Existing /mcp endpoint, typed input/output schemas and MCP Client tests | Verified locally; live recheck follows release |
| Agent calls same MCP tools | Existing actual Groq agent, restrictions and explicit approvals; no replacement response simulation | Implemented; fresh provider availability measured separately |
| Evaluation token endpoint | Unchanged /api/eval/token; evaluation users avoid Google dependencies | Verified locally |
| At least 25 actual intent results | Preserved original run and separate mixed retry, 23/25 combined | Historical measured evidence; not fresh release score |
| Production frontend/backend and public repository | Existing submission URLs in README | Release verification pending |
| Google location/nearby/routes | Places New, GPS/manual/pin selection, owned saved addresses, official restaurant markers, road/approximate ETA | Implemented; external API access pending live verification |
| Food photography and licensing | Commons per-file metadata validation, lazy cache, source/license credits, neutral failure handling | Metadata API verified; live loading pending |
| Order map and simulated timeline | Recorded destination routes and existing backend clock; no invented GPS | Implemented; browser checkout verified locally |
| Security/untrusted catalogue | Escaped search, catalogue treated as untrusted, dietary/budget/allergen checks stay server-side | Existing and new regression tests passed |
| Regression suite, builds, docs | 28 backend tests, five Chrome tests, typechecks/lint/builds passed | Verified locally |

Deployment and new provider measurements are appended to the verification report after actual execution. Optional group meals, voice input and Hinglish-specific guarantees are not claimed as completed.
