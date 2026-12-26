# Verification notes

## Local regression

Twenty-two backend unit and integration tests passed against the official MongoDB 7.0.14 binary running as a replica set. Tests cover strict discovered MCP output schemas, error envelopes, independent provider cooldowns, fallback, authenticated conversation isolation, rename/delete, duplicate chat request IDs, atomic reorder, budgets, allergens, diets, current catalogue data, single-use confirmation, high-value approval and cross-user isolation.

Type checking, linting and backend/frontend production builds passed. Four Playwright tests passed in Chrome. These cover signup, manual discovery, checkout, responsive widths, preferences, conversation persistence, cancellation and reorder while Genie has no LLM credentials. The final run completed normally. Target widths were 375, 768, 1280 and 1920 pixels.

## Production regression

All nine deployed REST/MCP checks passed after correcting tracking output-schema fields. See [raw checks](../evals/results/production-verification.json). The strict MCP client discovers the tool schemas before validating results. Error tool responses use the MCP error flag and text content, leaving successful structured schemas strict.

The live Vercel browser check passed the exact assessment prompt with real MCP preview, budget enforcement and explicit checkout, signup and preference persistence, manual catalogue/menu/cart/checkout, automatic progression to restaurant accepted, confirmed cancellation, reorder and all target viewport widths with no page errors. See [browser checks](../evals/results/product-browser-verification.json).

Screenshots in docs/screenshots include the actual desktop and mobile product views. Checkout and delivery remain simulated. Food illustrations are representative.

## Evaluation evidence

The original 25-intent run remains preserved in evals/results/latest.json. The product-upgrade retry has a separate mixed-provider checkpoint and output. Intent 2 passed a real MCP preview and explicit-confirmation flow with Groq openai/gpt-oss-120b. See [evaluation report](EVALUATION_IMPROVEMENTS.md) for final retry counts, provenance and remaining limitations. Historical passing records are retained as historical evidence and do not represent a fresh full regression run.

The final live browser run at 2026-12-25T20:07:21.962Z passed all five checks with zero page errors. It ran after the token-efficient agent and Qwen instruct-mode deployment. The original result and original checkpoint files were verified byte-for-byte unchanged against the archived pre-upgrade copies.


## Location release verification (2026-12-26)

The release adds saved locations, strict catalogue browse scope, optional filters, Commons licensing metadata and Google route estimates. Thirty-three backend tests and five Chrome regression scenarios pass; typechecks, lint and production builds pass. Production REST/MCP checks pass all nine checks. The first live location/UI run passed seven of eight checks with zero page errors: signup/connection, filter reset/zero state, geocoding, address persistence, preview/checkout, browser Google map/Places widget and all four viewport widths. Commons runtime search initially returned no licensed result; the follow-up adds an individually verified photo metadata index, with a final live recheck recorded separately.

The original latest.json, checkpoint.json and mixed-provider-final.json remain unchanged. A fresh 25-intent run uses location-upgrade-checkpoint.json and location-upgrade-fresh25.json, independent of historical results. The fresh run completed 19/25 (76%), with six failures; see the evaluation report. It uses the deployed Groq fallback configuration and records every model attempt and actual rate-limit headers. Request errors and missing previews remain failures; guardrails and expectations are not relaxed.
