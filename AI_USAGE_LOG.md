# AI Usage Log

This log records AI-assisted work performed during the Twiggy Genie development and final audit. It describes assistance actually used in this workspace. Human review, local tests and production checks remained the basis for accepting changes.

## Architecture and implementation

- Reviewed the AccioJob brief, official dataset README and all 40 intents against the repository architecture.
- Assisted with analysis of the shared commerce service, REST API, Streamable HTTP MCP server, Genie agent, MongoDB models and deployment configuration.
- Implemented and reviewed MCP schema hardening, assessment-user routing protection, provider cooldown handling and deterministic MCP recovery after provider failure.
- Preserved the official restaurant and dish IDs and kept Google Places discovery outside the orderable catalogue.

## Debugging and reliability

- Investigated failed intents 5, 7 and 15 using their exact profiles, expected outcomes and catalogue records.
- Confirmed the Pune Paneer Biryani and Delhi Chicken Biryani catalogue contradictions without inventing substitute dishes.
- Added bounded tool-call behavior, malformed-provider-request fallback and safe preview generation through the existing MCP tools.
- Reviewed provider-rate headers and stopped additional Groq retries when the quota was exhausted.

## Testing and verification

- Assisted with backend integration tests, MCP protocol tests, production catalogue parity checks, lifecycle checks and Playwright browser checks.
- Added controlled Groq-disabled tests for deterministic fallback, high-value double confirmation, unavailable-dish substitution approval and three unseen natural-language requests.
- Ran type checks, lint, production builds and the 40-intent forced-fallback evaluation.
- Inspected generated test results and deployment metadata manually before publishing reports.

## Documentation

- Assisted with README, ARCHITECTURE.md, FINAL_ASSESSMENT_AUDIT.md and FINAL_SUBMISSION_CHECKLIST.md updates.
- All scores and limitations in the reports are based on recorded artifacts. No AI-generated result was accepted without an executable test or direct production evidence.

## Review boundary

AI assistance does not replace security review, provider-account controls, Google API key restrictions, MongoDB account rotation or the official evaluator. Those items remain subject to external account access and assessment review.
