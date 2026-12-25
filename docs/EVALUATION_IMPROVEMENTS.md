# Evaluation improvements

## Baseline and audit

The original production run in `evals/results/baseline-v1.json` completed 25 intents with 14 passes (56%), zero detected constraint violations, 1.96 average tool calls and 27.13 seconds average latency. Cost was unavailable in that run.

The 11 failures included missing previews (2, 15), refusal checks requiring review (3, 12, 17, 24), a high-value expectation (5), and generic provider errors (6, 8, 10, 21). The original artifact did not retain enough detail to attribute every provider error to a specific cause. A later run explicitly observed rate limits. Intent 5 has a ₹400 profile budget and requests ten biryanis, so a high-value preview may be incompatible with the budget. Intent 6 names Spice House 7, which is absent from the catalogue. No constraints were relaxed to satisfy these expectations.

## Changes

`provider.ts` bounds retries, honors Retry-After and applies a process-local cooldown. Authentication errors are not retried. `agent.ts` limits tool results, deduplicates identical calls, preserves successful cart mutations on provider failure, and handles simple cart follow-ups through the real MCP tools. Confirmation remains server-controlled. The evaluation runner now checkpoints and supports resume, spacing and bounded concurrency.

The first baseline intent produced no preview and a reproduction showed Genie asking for a city already in the profile. The agent now passes the known profile to the model. A subsequent production test of the exact assessment request produced a ₹272, 20-minute vegetarian preview with no order placed before approval. A follow-up was rate limited in that test. See the production verification and final evaluation artifacts for measured results.

## Reproduction

```powershell
$env:EVAL_BASE_URL = 'https://twiggy-genie-k3lg.onrender.com'
$env:EVAL_COUNT = '25'
$env:EVAL_CONCURRENCY = '1'
$env:EVAL_INTENT_SPACING_MS = '60000'
$env:EVAL_PRICE_MODEL = 'openai/gpt-oss-20b'
npm.cmd run eval
```

Set `EVAL_RESUME=1` to resume the matching checkpoint. Provider quota and network availability can prevent completion. Results use heuristic language checks and require review. Cost covers recorded usage only.
