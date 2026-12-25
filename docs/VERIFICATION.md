# Verification notes

## Local checks

The production build, type checking and linting passed. Fourteen backend unit and integration tests passed against a real MongoDB 7.0.14 replica set, including the official MCP client over HTTP. The default MongoDB 8.3.16 Windows binary crashed with exit code 3221225477, so the test run used the official 7.0.14 binary in the ignored project cache.

Three Playwright tests passed in Chrome, covering signup, discovery, cart, preview, order placement, preference persistence and mobile navigation. The suite checked widths of 375, 768, 1280 and 1920 pixels.

## Production checks

The deployed MCP verification passed nine checks, including discovery, checkout, tracking, cancellation and user isolation. See [production-verification.json](../evals/results/production-verification.json). A live Genie assessment prompt returned a vegetarian preview for ₹272 with a 20-minute ETA and no order before approval. A follow-up doubling the quantity was rejected for exceeding the budget.

The live evaluation attempted 25 intents. Twelve passed, twelve were blocked by Groq rate limits and one lacked a preview. Overall success was 48%, with 92.3% among unblocked attempts. See [evaluation results](EVALUATION_IMPROVEMENTS.md) for limitations and [raw results](../evals/results/latest.json). Production availability and provider quota can change.
