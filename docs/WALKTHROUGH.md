# Technical walkthrough

## Why does confirmation live in code?

The model can misunderstand instructions or receive hostile data. In `commerce.ts`, `preview` creates a random, expiring ID bound to the user and a hash of the cart version, profile, restrictions and total. `place` rechecks the snapshot and consumes the ID in the same MongoDB transaction that creates the order. A unique confirmation index and transaction retries prevent duplicate orders. Orders above ₹2,000 also require `approveHigh`.

## When does Genie ask or act?

Search and cart operations are reversible. The prompt asks for clarification when a request is ambiguous. The server in `agent.ts` only allows placement after an exact approval response or a matching preview button. The model never receives the placement tool. High-value previews require two separate approvals. Cart changes invalidate the preview.

## Observed issue and retest

The initial local diagnostic returned 503 with PROVIDER_UNAVAILABLE before credentials were configured. The live production evaluation and subsequent retest are recorded in `evals/results/`.

A separate real MongoDB integration test exposed a checkout failure after saving request restrictions. Adding D0001 should have succeeded, but the tool returned CART_INVALID. Undefined optional limit fields had been stored as null by the database driver and were treated as active limits. `readCart` now normalizes optional fields and `tighten` omits undefined values before persistence. The full integration suite passed on retest.

The MCP output-schema test also caught a dataset discrepancy. The README describes spice levels 1–5, while 430 actual dishes have level 0. A schema that rejected level 0 caused valid search results to fail validation. The MCP and REST schemas now accept 0–5 while preserving the original values.

## Other discussion points

- MCP is a protocol for discovering and calling tools. `mcp.ts` exposes the commerce operations over Streamable HTTP. `agent.ts` connects through the official SDK client using the user’s bearer token.
- `domain.ts` maps dietary categories and normalized allergens to catalogue records. `commerce.ts` validates again on mutation, preview and placement.
- Catalogue descriptions never enter tool outputs. Structured fields are allowlisted. Authentication and ownership checks remain in code even if the model receives hostile text.
- ETA uses Haversine distance, configured speed and the maximum preparation time across items.
- `auth.ts` verifies signed JWTs. Every cart, confirmation, conversation and order is scoped to the verified subject.
- Order status is derived from the saved creation time and configured step duration. Polling persists progress. Cancellation is allowed only while placed or accepted.
- Render hosts the API and MCP together. Vercel hosts the frontend and Atlas provides transactions and persistence.
# Live Genie evaluation findings

The first production evaluation of intent 1 produced no preview. A separate reproduction showed Genie asking for the delivery city even though the evaluation profile already contained Bengaluru. The agent now supplies the stored city, diet, allergens, budget and parsed request limits to the model. Catalogue and cart decisions still use the validated MCP tools.

Intent 8 also returned `Preview is no longer active` on confirmation. The conversation schema omitted the `pending` field, so MongoDB discarded the approval state. The schema now persists it, and a MongoDB integration test checks the stored value. Live retest results are recorded in `evals/results/latest.json`.

The first 25-intent run after those fixes is preserved in `evals/results/baseline-v1.json`. Its language heuristic missed wording such as “shellfish” and “different” in an appropriate refusal. The evaluator now recognizes more refusal wording and records response text for review. Some provider streams also failed during that run. The agent limits search result size and retries once only before any cart mutation, preview or streamed answer.


## Product demonstration

Open Preferences and save the delivery address, diet, listed allergens and budget. Use Discover to search across dish, restaurant and cuisine names, narrow the optional filters, open a menu, and add a compatible dish. The shared cart supports quantity changes, removal and clearing. Review the subtotal, fees and address, then explicitly confirm the fresh preview. Checkout is simulated and collects no payment.

Orders shows the actual receipt, restaurant, quantities and address. Open tracking to see backend timestamps and status updates. Cancel while eligible, or choose Reorder to validate current prices and restrictions before replacing the cart. Reordering requires another preview and explicit approval.

In Genie, direct meal requests default to one serving and request an MCP preview. Use the recommendation cards, quantity follow-ups, less-spicy replacements and current order tracking. The interface shows only actual tool activity. Recent conversations persist, can be searched and renamed, and can be deleted after confirmation without clearing the cart.

Provider outages do not prevent Discover, cart, checkout, tracking, cancellation, preferences or external MCP use. The live Groq fallback check found separate request capacity on openai/gpt-oss-120b. Short token windows require bounded waits. See the evaluation report for completed measurements and outstanding limitations.


## Location-aware product demonstration

Open Discover: show catalogue-derived categories, saved-preference notice and real search results. Filters start collapsed. Apply maximum price 1 to show the truthful zero state, then Reset optional filters to recover compatible food without clearing dietary/allergen preferences.

Open the header location picker. Explain GPS permission and manual fallback, choose an address, review the pin and explicitly confirm it. Addresses belong to the signed-in user. An address change invalidates any earlier order preview. Maps use official restaurant coordinates; Google supplies addresses and routes, never replacement restaurants.

Show a dish photo's actual creator, source and license. Explain that images are representative and do not establish ingredients or allergy safety. Missing photos retain neutral placeholders and do not disable commerce.

Add a compatible item, review total/address/ETA, and explicitly confirm a fresh preview. Track the recorded order destination on the route map. Delivery status is a backend simulation; no real delivery person GPS is claimed. A legacy/manual order without confirmed coordinates explicitly shows that a route was not recorded.

Quote the evaluation report precisely: historical mixed-provider results and fresh release results are separate. Never present retained historical passes as a clean score for the latest release. Show raw provider/model provenance and remaining failures.
