# Twiggy Genie

A simulated food-ordering application with a React workspace, a MongoDB commerce API, authenticated Streamable HTTP MCP tools and an LLM-powered ordering assistant.

## Architecture at a glance

```mermaid
flowchart LR
  UI[React and Vite] --> API[Express REST and Genie]
  API --> MCP[Authenticated MCP]
  MCP --> Commerce[Shared commerce rules]
  API --> Commerce
  Commerce --> DB[(MongoDB Atlas)]
  API --> Groq[Groq tool-calling models]
  API --> Places[Google Places and Routes]
```

The backend uses Node.js, TypeScript, Express, Mongoose, the MCP TypeScript SDK and the Vercel AI SDK. The frontend uses React, Vite and TypeScript. [Architecture and trade-offs](ARCHITECTURE.md) and the [final assessment audit](FINAL_ASSESSMENT_AUDIT.md) cover the trust boundaries and verification evidence.

## Submission links

| Resource | Status |
| --- | --- |
| Public GitHub repository | [manthri-kumar/twiggy-genie](https://github.com/manthri-kumar/twiggy-genie) |
| Vercel application | [Twiggy Genie](https://frontend-alpha-rose-16.vercel.app) |
| Render API | [Production backend](https://twiggy-genie-k3lg.onrender.com) |
| Remote MCP | [Production endpoint](https://twiggy-genie-k3lg.onrender.com/mcp) |

The frontend and backend health checks were verified publicly. Genie depends on Groq availability and quota.

The final reliability pass retries malformed Groq tool-call requests on the next configured model, deduplicates tool mutations, and bounds repeated catalogue searches and total tool calls per turn. It does not substitute external restaurants or bypass MCP guardrails. The official dataset has no Paneer Biryani in Pune and no Chicken Biryani in Delhi, so Genie explains those unavailable requests and waits for the user to choose a retrieved alternative.

When every configured model fails, Genie has a provider-independent recovery path. It extracts constraints and quantity, uses the authenticated MCP catalogue tools, validates candidates through the shared commerce service, and creates the same confirmation preview. Exact unavailable dishes produce retrieved alternatives and a question before substitution. Recovery is generalized and emits a `fallback_execution` trace.

<!-- CURRENT_EVALUATION_START -->
The [fresh final production audit](evals/results/final-audit-fresh25.json) passed **22/25 (88%)** with zero detected constraint violations, 3.48 average tool calls and 18.33 seconds average latency. One intent was blocked by a provider error and two did not produce the requested preview. Recorded usage is estimated at US$0.0410–0.0627 using published Groq rates. This run used adaptive model fallback. See the [final assessment audit](FINAL_ASSESSMENT_AUDIT.md) for limitations and evidence.

The mixed retry retains all 12 original passes and adds 11/13 successful live retries. The combined result is 23/25 (92.0%). This combines historical results and new model-fallback results. It is not a clean single-model or single-release regression score.

Intent 2’s real preview and confirmation flow passed. [Measured results and limitations](docs/EVALUATION_IMPROVEMENTS.md) include provider attribution for every result. Production REST/MCP verification passed 9 checks, and [live browser evidence](evals/results/product-browser-verification.json) records the deployed UI checks.

A fresh 25-intent location-release run completed **19/25 (76%)**, with six failures and zero detected constraint violations. It uses the adaptive three-model Groq configuration, separately from the historical mixed score above. [Raw results](evals/results/location-upgrade-fresh25.json) and [the report](docs/EVALUATION_IMPROVEMENTS.md) describe errors and measurement limits.

With Groq deliberately disabled, the provider-independent fallback completed **37/40 (92.5%)** official intents with zero detected constraint violations. The three misses are catalogue contradictions where the requested exact dish is unavailable in the profile city. Three unseen natural-language requests also produced real MCP previews. See [forced fallback results](evals/results/final-fallback40.json) and [unseen fallback results](evals/results/final-fallback-unseen.json).

The subsequent targeted retry produced **23/25 (92%)**, averaging 3.52 tool calls and 26.69 seconds. It retains earlier results and mixes releases and models. Intent 5 exceeded its profile budget and intent 15 lacked the requested catalogue dish. Cost was unavailable. See the [follow-up artifact](evals/results/location-upgrade-followup.json) for the measured results.
<!-- CURRENT_EVALUATION_END -->

## Location and catalogue upgrade

Delivery addresses support locations across India through one Google Places search bar, GPS or draggable pins. Unsupported addresses can be saved; the official six-city catalogue remains unchanged and checkout is blocked outside its service areas. Discover has a separate Explore city selector that leaves the saved address unchanged. [India-wide location behavior and verification](docs/INDIA_LOCATIONS.md).

For a confirmed non-assessment location, Discover and non-ordering Genie requests can also query live Google Places restaurants near the saved coordinates (5 km by default, expandable to 10/20 km) or a requested Indian area. Results show only fields returned by Google, with fresh photo attribution and an explicit external/no-ordering notice; no live listing is treated as a Twiggy menu, allergen guarantee, price quote or delivery promise. The official catalogue remains the only ordering source. Live listing traces persist only place IDs and refresh metadata, not Google labels or photos. [Live discovery design and limitations](docs/INDIA_LOCATIONS.md#live-restaurant-discovery).

Discover now uses saved preferences independently of temporary chat/cart restrictions. Blank numeric filters are omitted, filters open on request, and empty pagination reads 0–0. Checkout continues to enforce active restrictions. Categories and recommendations come from the official catalogue and actual order history.

The header opens a location picker with Google Places New, GPS, draggable map pins, manual fallback and owned Home/Work/Other addresses. Changes require explicit confirmation and invalidate existing previews. Restaurant pins use official coordinates. Routes display actual Google road estimates when available and clearly labelled straight-line estimates otherwise. Delivery progression remains simulated, with no invented driver GPS. Assessment users retain deterministic ETA calculations and make no checkout route requests.

Food photos resolve lazily by normalized dish name and dietary variant. Production defaults to Wikimedia Commons with per-image creator, source and license validation, metadata caching and attribution. Missing, irrelevant or failed photos show a neutral fallback. TheMealDB key 1 is development-only; production use requires an authorized non-test key and explicit configuration. See [integration setup and limitations](docs/LOCATION_AND_PHOTOGRAPHY.md).

Required configuration: Vercel `VITE_GOOGLE_MAPS_API_KEY`; Render `GOOGLE_MAPS_SERVER_API_KEY`. Optional `VITE_GOOGLE_MAP_ID`, `IMAGE_PROVIDER=commons`, `IMAGE_CACHE_HOURS=168`. Never put the server key in Vite variables. Browser referrer restrictions and server API restrictions must match the deployed domains and APIs. No credentials belong in Git. The existing Sarathi application and cloud project configuration are outside this release.

[Assessment compliance](docs/ASSESSMENT_COMPLIANCE.md) and [verification evidence](docs/VERIFICATION.md) distinguish measured production behavior from implementation and provider limitations.

## Features

- Signup, login, JWT sessions and delivery profiles
- Search and menu filtering over the official catalogue
- Single-restaurant carts, server-calculated totals and distance-based ETAs
- Diet, allergen, budget, availability and delivery-time checks
- Eight required MCP tools plus cart editing, order listing and high-value confirmation
- Streaming Genie chat with actual MCP calls and visible tool activity
- Expiring, single-use order previews and an additional confirmation above ₹2,000
- Timestamp-based order simulation, history and cancellation

![Genie workspace](docs/screenshots/genie-workspace.png)

## Local setup

Install Node.js 22.12 or newer and a MongoDB replica set. MongoDB Atlas supports the transactions used for checkout. A standalone MongoDB instance does not.

Run these commands from PowerShell in the project root.

```powershell
npm.cmd ci
.\scripts\download-data.ps1
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
```

Edit the ignored `backend/.env` securely. Set `MONGODB_URI` to a replica-set or Atlas URI and `JWT_SECRET` to a random string of at least 32 characters. Set `GROQ_API_KEY` to enable Genie. The example model can be changed using `GROQ_MODEL`. The backend URL and frontend origin must match the actual deployment.

```powershell
npm.cmd run seed
npm.cmd run dev
```

Open http://localhost:5173. The backend listens on http://localhost:4000. Seeding is idempotent and preserves the original IDs. The official data is excluded from Git because redistribution permission has not been established. The download script uses the assessment’s official URL.

## Testing access and AI usage

The public application supports creating a new account on the signup page. No shared password is published. For automated MCP testing, obtain an isolated bearer token from `/api/eval/token` using the example below. Keep tokens private.

Genie uses Groq tool-calling models configured on the server. AI assistance was used to implement and review code, tests and documentation. Commerce validation, confirmation and order state are enforced by application code. Evaluation results come from actual provider and MCP calls, with failed and historical runs retained. The application does not collect payments or perform real deliveries.

## Environment

| Variable | Purpose |
| --- | --- |
| MONGODB_URI | Backend database connection string |
| JWT_SECRET | Backend signing secret, at least 32 characters |
| PORT | Backend port, default 4000 |
| FRONTEND_ORIGIN | Allowed browser origin |
| PUBLIC_BACKEND_URL | Reachable backend origin used by the Genie MCP client |
| GROQ_API_KEY | Server-only provider credential |
| GROQ_MODEL | Provider model identifier |
| SEED_CATALOGUE | Set to `true` to download and seed the official catalogue on startup when counts differ |
| DELIVERY_SPEED_KMH | ETA speed, default 20 |
| SIM_STEP_SECONDS | Seconds per order stage, default 60 |
| VITE_API_URL | Public frontend backend origin |

## API

Public routes include `GET /api/health`, `POST /api/auth/signup`, `POST /api/auth/login` and `POST /api/eval/token`. Other API routes and `/mcp` require `Authorization: Bearer TOKEN`.

Signup takes `{ "profile": { "name", "email", "address", "city", "diet", "allergens", "budget" }, "password" }`. Login takes email and password. Profile coordinates are optional. Supported diets are `veg`, `jain`, `eggetarian` and `nonveg`.

Authenticated routes include `GET/PUT /api/profile`, `POST /api/search`, `GET /api/menu/:id`, `GET/POST /api/cart`, `POST /api/orders/preview`, `POST /api/orders/place`, `POST /api/orders/confirm-high`, `GET /api/orders`, `GET /api/orders/:id`, `POST /api/orders/:id/cancel` and `POST /api/chat`. Chat streams newline-delimited JSON events. Cart mutation accepts an operation, dishId, quantity and optional newDishId. Request filters can be cleared explicitly through `POST /api/cart/reset-constraints`; profile restrictions remain active.

## Evaluation token and MCP

The public token endpoint creates a fresh isolated evaluation user. It returns exactly a token field.

```powershell
$body = @{
  diet = "veg"
  allergens = @("peanut")
  city = "Bengaluru"
  budget = 500
} | ConvertTo-Json
$result = Invoke-RestMethod -Uri "http://localhost:4000/api/eval/token" `
  -Method Post -ContentType "application/json" -Body $body
$result.token
```

Use that token as a bearer token for the Streamable HTTP endpoint at `http://localhost:4000/mcp`. In MCP Inspector, choose Streamable HTTP, enter the endpoint and add the Authorization header. Connect, list tools, search, add a returned dish ID, view the cart and preview the order. Place only after the user approves that specific preview. Above ₹2,000, call `confirm_high_value` after the second approval before placing.

A typical client configuration is shown below. Client configuration syntax varies by host.

```json
{
  "mcpServers": {
    "twiggy": {
      "type": "streamable-http",
      "url": "http://localhost:4000/mcp",
      "headers": { "Authorization": "Bearer YOUR_TOKEN" }
    }
  }
}
```

| Tool | Example arguments |
| --- | --- |
| search_restaurants | `{"cuisine":"South Indian","maxPrice":400,"maxEta":45}` |
| get_menu | `{"restaurantId":"R001"}` |
| add_to_cart | `{"dishId":"D0001","quantity":1}` |
| view_cart | `{}` |
| preview_order | `{}` |
| place_order | `{"confirmationId":"ID_FROM_PREVIEW"}` |
| track_order | `{"orderId":"ORDER_ID"}` |
| cancel_order | `{"orderId":"ORDER_ID"}` |
| update_cart | `{"operation":"set","dishId":"D0001","quantity":2}` |
| confirm_high_value | `{"confirmationId":"ID_FROM_PREVIEW"}` |
| list_orders | `{}` |

Responses contain structured content and a JSON text representation. Tool failures include a machine-readable error code. Search results contain `items` with a dish, restaurant and ETA. A preview includes `confirmationId`, expiry, address, total and whether another confirmation is required. Search supports additional filters published through MCP tool discovery.

## Safety and assumptions

The server enforces profile restrictions and accumulated request restrictions at search, cart mutation, preview and placement. Catalogue allergen information is incomplete and cannot guarantee medical safety. Restaurant descriptions are excluded from agent-facing responses. The model cannot place orders through its tool set. The application handles explicit approval and high-value confirmation.

The cart supports one restaurant at a time. Delivery fees are zero for this assessment. ETA is maximum item preparation time plus Haversine travel time at the configured speed. City-centre coordinates are used when the profile has no coordinates. Cancellation is permitted during PLACED and ACCEPTED. No payment or real delivery occurs.

## Verification

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd run test:browser
```

The integration suite starts a real temporary MongoDB replica set and uses the official MCP SDK over HTTP. MongoDB binaries are downloaded by mongodb-memory-server. On Windows machines where its default binary crashes, use a compatible installed MongoDB binary.

```powershell
python scripts/fetch-test-mongo.py
$env:MONGOMS_SYSTEM_BINARY = (Resolve-Path .cache/mongodb7/mongod.exe).Path
$env:MONGOMS_VERSION = "7.0.14"
npm.cmd test
npm.cmd run test:browser
```

Playwright uses the installed Chrome channel. Browser tests exercise signup, catalogue, cart and checkout. Local verification results are recorded in [verification notes](docs/VERIFICATION.md).

## Live evaluations

With a running backend, seeded database and provider key configured, run

```powershell
$env:EVAL_BASE_URL = "http://localhost:4000"
npm.cmd run eval
```

The runner creates isolated users, sends real sample intents to Genie, inspects tool events and cart/order state, and performs approval turns for previews. Results are written to `evals/results/latest.json`. Set `EVAL_COUNT=25` for the baseline subset, `EVAL_SPACING_MS` for request spacing, `EVAL_CONCURRENCY` for bounded concurrency, and `EVAL_RESUME=1` to resume a matching checkpoint. Use `EVAL_PRICE_MODEL=openai/gpt-oss-20b` only when that model is configured. Cost estimates cover recorded usage only. Language-quality checks require manual review. See [evaluation improvements](docs/EVALUATION_IMPROVEMENTS.md) for measured results and limitations.

The preserved pre-fallback run recorded 12/25 passes (48%). Current retry measurements appear above and in the evaluation report.

The latest clean normal hybrid run is recorded in `evals/results/normal-hybrid40.json`: 32/40 overall (80%), 39 completed, one provider-blocked intent and zero detected constraint violations. A separate `evals/results/hinglish-normal10.json` records ten normal-provider Hinglish conversations. These artifacts are separate from the provider-independent fallback score and preserve the actual rate-limit/model transitions.

## Deployment

1. Use the existing public repository `manthri-kumar/twiggy-genie`. Authenticate GitHub CLI securely if needed and push verified changes to its existing main branch.
2. Use the existing Atlas database with transaction support and its configured database user. Configure network access for Render. Set `SEED_CATALOGUE=true` on Render to download and seed the official dataset at startup. The seed checks record counts and preserves IDs.
3. Keep the existing Render service connected to the repository and `render.yaml`. Set the secret environment variables in Render. Set `PUBLIC_BACKEND_URL` to the service’s HTTPS origin and `FRONTEND_ORIGIN` to the Vercel origin. Do not commit secrets.
4. Keep the existing Vercel project connected to this repository with the root directory set to the repository root. The included `vercel.json` builds the frontend workspace and handles SPA routes. Set `VITE_API_URL` to the Render HTTPS origin before building.
5. Update CORS to the actual Vercel origin. Test signup, login, discovery, chat, checkout and tracking. Obtain an evaluation token and connect a real MCP client to the deployed endpoint. Verify the public repository and both submission links.

Free Render services may sleep and take time to start. No paid infrastructure is provisioned by this project.

After deployment, verify the backend with the real MCP client.

```powershell
$env:VERIFY_BASE_URL = "https://YOUR_RENDER_SERVICE"
$env:VERIFY_GENIE = "1"
node scripts/verify-production.mjs
```

The script creates isolated verification users and a simulated order, then cancels it. It writes the observed checks to `evals/results/production-verification.json`. Set `VERIFY_LOCAL=1` to write a separate local result.

## Further reading

- [Architecture](ARCHITECTURE.md)
- [Technical walkthrough](docs/WALKTHROUGH.md)
- [Dataset inspection](docs/DATASET.md)
- [Verification notes](docs/VERIFICATION.md)
- [Implementation checklist](IMPLEMENTATION_PLAN.md)
- [AI usage log](AI_USAGE_LOG.md)
- [Final submission checklist](FINAL_SUBMISSION_CHECKLIST.md)
- [Bonus feature verification](docs/BONUS_FEATURES.md)

## Functional product upgrade

Genie chat renders Markdown, actual tool progress, catalogue dish cards, order previews and tracking cards. Messages can be stopped or retried, and completed tool results persist with conversation history. Conversations have deterministic titles, search, rename and confirmed deletion. Cart state is shared across conversations, and saved preferences remain enforced.

Discover supports restaurant, dish and cuisine search, dietary and allergen filters, price, ETA, spice, rating, restaurant availability, sorting, menus and quantity controls. Representative illustrations are explicitly labelled. Manual checkout continues without any LLM credentials.

Orders show restaurant and dish details, prices, delivery address, short references, active and previous orders, and a five-step timeline refreshed from the backend every five seconds. Cancellation requires confirmation and backend eligibility. Reorder validates current catalogue prices and restrictions atomically, replaces the cart only when valid, and requires a new checkout preview.

Provider configuration supports model-specific Groq cooldowns and bounded waits for short token windows. Defaults try openai/gpt-oss-20b, openai/gpt-oss-120b and the emergency qwen/qwen3.8-27b preview fallback. Preview models can change or be retired. Actual account access can differ. LLM_PROVIDER, GROQ_MODEL, GROQ_FALLBACK_MODELS, LLM_FALLBACK_PROVIDER, GEMINI_API_KEY and GEMINI_MODEL configure optional Gemini support. Gemini remains disabled for this deployment, per the existing-Groq-only preference. No paid credits were purchased.

Local verification passed 22 backend tests, type checks, lint and production builds. Four Chrome browser journeys passed, including manual ordering, preference persistence, conversation recovery, reorder and cancellation without an LLM. The final browser run completed normally.

Account email remains read-only to preserve the current login identity flow. Nutrition values are absent from the official catalogue.

## Bonus features

- Voice ordering uses the browser SpeechRecognition API with an English-India locale, visible listening state and a typed fallback when speech is unavailable.
- Hinglish requests are detected and the Genie response path preserves precise dish, price, safety and confirmation wording while replying in friendly Hinglish. Ten deterministic MCP-backed Hinglish regression conversations pass.
- Group ordering is available at `/group`. Authenticated users can create a shareable invitation link, join it, add only official catalogue dishes validated against their own diet/allergens, and move the shared items into the owner's normal guarded cart and preview flow.
- Discover requests `/api/recommendations/context` for time-of-day picks and current Open-Meteo conditions. Weather ranking prioritizes shorter-prep compatible catalogue dishes during rain and rating during clear conditions. Weather failure is non-fatal and never invents menu or delivery facts.

These features are additive and do not alter the official restaurant/dish dataset or bypass MCP guardrails. Browser support for voice depends on the installed browser's SpeechRecognition implementation.

[Live Genie preview](docs/screenshots/production-genie-preview.png) · [Desktop order tracking](docs/screenshots/production-orders-desktop.png) · [Mobile order tracking](docs/screenshots/production-orders-mobile.png)
