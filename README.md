# Twiggy Genie

A simulated food-ordering application with a React workspace, a MongoDB commerce API, authenticated Streamable HTTP MCP tools and an LLM-powered ordering assistant.

## Submission links

| Resource | Status |
| --- | --- |
| Public GitHub repository | [manthri-kumar/twiggy-genie](https://github.com/manthri-kumar/twiggy-genie) |
| Vercel application | [Twiggy Genie](https://frontend-alpha-rose-16.vercel.app) |
| Render API | [Production backend](https://twiggy-genie-k3lg.onrender.com) |
| Remote MCP | [Production endpoint](https://twiggy-genie-k3lg.onrender.com/mcp) |

The frontend and backend health checks were verified publicly. Genie depends on Groq availability and quota.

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

The latest production run attempted 25 intents. 12 passed, 12 were rate limited and one lacked a preview. Overall success was 48%, or 92.3% among unblocked attempts. See [measured results](docs/EVALUATION_IMPROVEMENTS.md).

## Deployment

1. Authenticate GitHub CLI securely with `gh auth login`. Create a new public repository named `twiggy-genie` from this directory after checking the staged files.
2. Create an Atlas database with transaction support and a least-privilege database user. Configure network access for Render. Set `SEED_CATALOGUE=true` on Render to download and seed the official dataset at startup. The seed checks record counts and preserves IDs.
3. Create a free Render web service from the repository using `render.yaml`. Set the secret environment variables in Render. Set `PUBLIC_BACKEND_URL` to the service’s HTTPS origin and `FRONTEND_ORIGIN` to the Vercel origin. Do not commit secrets.
4. Import the repository into Vercel with the root directory set to the repository root. The included `vercel.json` builds the frontend workspace and handles SPA routes. Set `VITE_API_URL` to the Render HTTPS origin before building.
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

## Failed-intent retry status

The direct meal request prompt now defaults to one serving and requires a cart preview. All 14 backend tests pass. Live verification of the missing preview remains blocked by Groq quota. The 12 passing intent records were preserved without rerunning them. Intent 2 was retried and received a provider rate-limit response. Twelve failed intents remain pending. The original 25-intent report remains unchanged.

Groq returned 0 remaining requests out of 100, Retry-After 864 seconds, and a request-reset header of 24h0m0s. The retry was paused after saving its checkpoint. The wrapper honors Retry-After and the runner records rate headers, waits at least 90 seconds between intents, and pauses when a quota wait exceeds five minutes. See [retry progress](evals/results/retry-progress.json) and the preserved before-retry.json artifact. No improved success score is claimed.

Latest quota check at 2026-12-25T18:47:56.581Z again returned a rate limit for intent 2. The production response retained Groq headers showing 0/100 requests remaining and Retry-After of 864 seconds. The provider cooldown is still active, so this does not establish a fresh upstream quota reading. The request-reset header was 24h0m0s. The earliest suggested retry is 2026-12-25T19:00:19.332Z. This time does not guarantee enough quota for a full intent. All 12 original passing records were verified unchanged. Twelve other failed intents remain unattempted in this retry, and intent 2 remains blocked. The recorded overall score remains 12/25 (48%).


## Functional product upgrade

Genie chat renders Markdown, actual tool progress, catalogue dish cards, order previews and tracking cards. Messages can be stopped or retried, and completed tool results persist with conversation history. Conversations have deterministic titles, search, rename and confirmed deletion. Cart state is shared across conversations, and saved preferences remain enforced.

Discover supports restaurant, dish and cuisine search, dietary and allergen filters, price, ETA, spice, rating, restaurant availability, sorting, menus and quantity controls. Representative illustrations are explicitly labelled. Manual checkout continues without any LLM credentials.

Orders show restaurant and dish details, prices, delivery address, short references, active and previous orders, and a five-step timeline refreshed from the backend every five seconds. Cancellation requires confirmation and backend eligibility. Reorder validates current catalogue prices and restrictions atomically, replaces the cart only when valid, and requires a new checkout preview.

Provider configuration supports model-specific Groq cooldowns and bounded waits for short token windows. Defaults try openai/gpt-oss-20b, openai/gpt-oss-120b and llama-3.1-8b-instant. Actual account access can differ. LLM_PROVIDER, GROQ_MODEL, GROQ_FALLBACK_MODELS, LLM_FALLBACK_PROVIDER, GEMINI_API_KEY and GEMINI_MODEL configure optional Gemini support. Gemini remains disabled for this deployment, per the existing-Groq-only preference. No paid credits were purchased.

Local verification passed 18 backend tests, type checks, lint and production builds. Four browser journeys passed, including manual ordering, preference persistence, conversation recovery, reorder and cancellation without an LLM. The Windows browser-test teardown required stopping its isolated test servers after all assertions passed. Production and evaluation evidence is recorded separately in docs/EVALUATION_IMPROVEMENTS.md.
