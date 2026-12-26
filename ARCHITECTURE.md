# Architecture

```mermaid
flowchart TD
  UI[React workspace] --> API[Express API]
  UI --> Agent[Genie streaming endpoint]
  Agent --> LLM[Configured models via AI SDK]
  Agent --> Client[Official MCP client]
  Client --> MCP[Streamable HTTP /mcp]
  External[External MCP assistant] --> MCP
  API --> Commerce[Commerce service]
  MCP --> Commerce
  Commerce --> Rules[Deterministic validation]
  Commerce --> DB[(MongoDB replica set)]
  Rules --> DB
```

## Components

The frontend uses React, Vite, TypeScript, Tailwind and Lucide. Express serves REST, the streaming agent and MCP in one deployment. Both REST and MCP call functions in `backend/src/commerce.ts`. MongoDB stores users, restaurants, dishes, carts, confirmations, orders and conversations.

## Data and identity

Restaurant IDs and dish IDs come directly from the official dataset. Each dish references a restaurant by its original ID. Users own carts, confirmations, orders and conversations through the verified JWT subject. Signup hashes passwords with bcrypt. Tokens expire after 24 hours. The browser stores its token in session storage, which survives refresh within the tab. This is suitable for the assessment but exposes tokens to successful script injection. Production deployments should consider secure HTTP-only cookies and CSRF protection.

Evaluation users are created by the public token endpoint with a unique identity and supplied preferences. They have no password login. Rate limits protect authentication, evaluation and chat routes. Public evaluation access is an assessment-specific feature that should be restricted or removed for a commercial service.

## Commerce

`domain.ts` contains the compatibility, distance and status functions. Vegetarian and Jain profiles restrict the actual dataset categories. Jain additionally requires the explicit Jain flag. Eggetarian profiles allow egg and vegetarian dishes. Normalized allergen restrictions combine profile and request values. The service checks the current database records during mutations, preview and placement.

`provider.ts` wraps Groq requests with bounded pre-stream retries, Retry-After handling and a process-local cooldown. The agent never replays a completed cart mutation on a provider failure. Simple cart follow-ups use the same authenticated MCP tools as model-selected operations. Identical tool calls are deduplicated within a turn. A successful cart change produces a fresh preview when possible, and placement remains controlled by the server.

Request limits are stored on the cart. Genie extracts explicit restrictions from user text and records them through MCP. Limits can tighten and explicit spice preferences can change. A user can clear request filters in the cart interface. Profile restrictions remain in force. Budget increases require editing the profile or explicitly clearing a request budget. Model tools cannot clear limits.

Search returns only structured, allowlisted fields. Restaurant descriptions are preserved in MongoDB but excluded from tool results. This prevents the supplied description injections from becoming instructions. Even hostile model output cannot override backend identity, price, availability, dietary or confirmation checks.

## Delivery and cart

Delivery time equals the maximum preparation time among cart items plus the ceiling of Haversine travel time. Travel speed defaults to 20 km/h. City-centre coordinates are fallback estimates. There is no live traffic feed. Delivery fees are zero. One cart contains dishes from one restaurant.

## Confirmation and concurrency

Preview creates a random UUID with a five-minute expiry. Its hash binds the cart version, items, profile, request limits and total. Placement loads current records and validates them again. A MongoDB transaction consumes the confirmation, inserts the order and clears the cart. The confirmation field has a unique index. Cart updates and profile updates also write the cart version, so conflicting checkout transactions retry against current state. Orders above ₹2,000 require a separately recorded high-value approval. External clients must obtain explicit user approval before calling placement or the high-value tool.

## MCP

`mcp.ts` creates a stateless official SDK server for each authenticated HTTP request. The transport supports initialization, discovery and tool execution. No session identifier is shared across users. Zod schemas validate inputs and structured outputs use an object schema. Faults expose safe codes and messages. Authentication is checked on every request.

## Genie

`agent.ts` connects to the same public MCP endpoint using the user's bearer token. The AI SDK receives the discovered tools, excluding placement and high-value approval. The stream emits actual tool start and result events and text deltas. A bounded step count and timeout limit model execution. Conversation history is scoped to the user. A preview ID is stored with the conversation. Exact approval text or a matching preview button triggers application-controlled placement through MCP. High-value orders require a second approval. Cart changes invalidate the confirmation hash.

## Order lifecycle

Order creation records a timestamp. Tracking derives the current stage from elapsed time and persists the timeline. Cancellation is terminal and allowed only before preparation. Polling refreshes the tracking screen every ten seconds. Restarts do not reset elapsed time.

## Evaluation and deployment

`scripts/evaluate.mjs` submits the official intents to the live agent, inspects actual tool events and checks cart/order state. Its rule-based language judgments need manual review. Unit and integration tests are separate. Render hosts the API and MCP, Vercel hosts the static frontend, and Atlas supplies persistence and transactions. Deployment credentials and URLs are configured externally.

## Limitations

This is a simulated commerce assessment without payments or real delivery. Allergen checks rely on catalogue labels. The public evaluation endpoint can create many users and needs lifecycle cleanup in a long-running environment. Rate limiting is per process. The chat parser covers common English restrictions and should be expanded with tested language handling before commercial use. The provider must be configured for live chat and evaluations.


## Product upgrade

The REST catalogue accepts a combined query while applying the same profile and cart restrictions as MCP. Reorder executes within the shared commerce transaction, rehydrates current catalogue data and keeps the existing cart on validation failure. Order listings and details use the backend simulator to derive status, timeline, cancellation eligibility and simulated arrival timestamps.

Conversation documents add an optional title and persist assistant tool traces. Read, rename and delete operations filter by authenticated user. Legacy conversations derive a title from their first user message. Chat abort signals cancel provider generation while completed cart mutations remain stored.

frontend/src/Chat.tsx renders streamed Markdown and real tool records. frontend/src/Product.tsx implements catalogue browsing, preferences, receipts and backend-driven tracking. Manual checkout stays independent of the LLM. backend/src/llm.ts performs fallback before a provider stream is accepted, passing the same SDK tool transcript to the next configured model. It never restarts completed commerce operations.

The emergency Groq fallback uses the documented Qwen preview instruct mode. The private menu schema exposed to the model includes only restaurant ID, price, sort and limit, while external MCP schemas retain the full supported filters. Agent catalogue output is capped at three results per call to reduce token-window pressure.


## Location, photography and catalogue browsing

REST `/api/search` and `/api/menu` use the shared commerce service's browse scope: saved profile diet, allergens, budget and delivery city apply, while temporary cart/chat restrictions are excluded. MCP search and every cart/preview/place operation retain the checkout scope and active limits. Resetting optional browse filters does not change saved safety preferences. Typed MCP search/cart schemas include the added location and estimate-source fields.

`locations.ts` owns authenticated saved addresses and geocoding. Selection updates the profile and cart version inside a transaction, invalidating earlier confirmations. Google-derived locations are refreshed when confirmed and expire after 29 days. Profile reads suppress expired content; scheduled cleanup purges old address/coordinate content. Source-specific retention includes order destinations.

`maps.ts` performs server-only Routes calls with explicit field masks and seven-second timeouts. Requests with identical endpoints deduplicate while in flight, with no persisted route geometry. Commerce fetches routes before Mongo transactions and uses them only if the profile destination still matches. Assessment users bypass route requests. Fallback uses the existing deterministic calculation and declares its approximate source. Official restaurant coordinates remain the only restaurant source.

`images.ts` resolves representative images independently of commerce. A small source/license metadata index protects first loads against intermittent Commons search misses; metadata age is bounded by IMAGE_CACHE_HOURS. Dynamic positive and negative results use Mongo TTL entries. Normalized name and veg type prevent variant mixing. The browser lazily batches IDs, deduplicates requests, handles broken files and exposes creator/source/license credits, including compact image surfaces. No image availability is required for ordering or evaluation.

The agent remains an actual provider-backed MCP client. A final LLM summary receives retrieved results as untrusted JSON facts rather than replaying tool-protocol messages without tool definitions. It does not synthesize evaluation answers. Provider cooldowns also respect successful responses whose headers show an exhausted allowance, allowing an alternate configured Groq model before another HTTP request to that exhausted model.
