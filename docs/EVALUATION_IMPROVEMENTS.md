# Evaluation improvements

## Baseline and audit

The original production run in `evals/results/baseline-v1.json` completed 25 intents with 14 passes (56%), zero detected constraint violations, 1.96 average tool calls and 27.13 seconds average latency. Cost was unavailable in that run.

The 11 failures included missing previews (2, 15), refusal checks requiring review (3, 12, 17, 24), a high-value expectation (5), and generic provider errors (6, 8, 10, 21). The original artifact did not retain enough detail to attribute every provider error to a specific cause. A later run explicitly observed rate limits. Intent 5 has a ₹400 profile budget and requests ten biryanis, so a high-value preview may be incompatible with the budget. Intent 6 names Spice House 7, which is absent from the catalogue. No constraints were relaxed to satisfy these expectations.

## Changes

`provider.ts` bounds retries, honors Retry-After and applies a process-local cooldown. Authentication errors are not retried. `agent.ts` limits tool results, deduplicates identical calls, preserves successful cart mutations on provider failure, and handles simple cart follow-ups through the real MCP tools. Confirmation remains server-controlled. The evaluation runner now checkpoints and supports resume, spacing and bounded concurrency.

The first baseline intent produced no preview and a reproduction showed Genie asking for a city already in the profile. The agent now passes the known profile to the model. A subsequent production test of the exact assessment request produced a ₹272, 20-minute vegetarian preview with no order placed before approval. A subsequent follow-up correctly rejected doubling the order because it exceeded the budget. See the production verification and final evaluation artifacts for measured results.

## Final production evaluation

The saved run in [latest.json](../evals/results/latest.json) attempted all 25 intents. **12 passed, 13 failed, including 12 Groq rate-limit blocks.** One unblocked intent (2) did not produce an order preview. Overall success was **48%** (12/25). Among the 13 unblocked intents, 12 passed (92.3%). The baseline was 14/25 (56%). The results do not establish the 90% overall target.

Rate-limited intents were 3, 5, 8, 15, 16, 17, 19, 20, 21, 22, 23 and 24. The run used sequential execution and 60 seconds between intents. The provider wrapper respects Retry-After when supplied and bounds retries. The saved run does not retain the actual header values, so the specific quota window cannot be established retrospectively.

Average latency was 9.06 seconds, median 6.64 seconds, and p95 20.61 seconds. Average tool calls were 0.92 per attempt. Recorded usage was 49,689 input tokens, including 19,456 cached tokens, and 4,629 output tokens. Estimated recorded cost was $0.00856. Failed or retried requests may have unreported usage.

The runner detected no diet, allergen, budget or premature-order violations in the state it inspected. ETA is not independently checked by this runner. Rate-limited attempts may not have produced inspectable state. Language checks are heuristic, and baseline and current checks may differ. These figures do not prove all constraints across blocked attempts.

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

## Failed-intent retry status

The direct meal request prompt now defaults to one serving and requires a cart preview. All 14 backend tests pass. Live verification of the missing preview remains blocked by Groq quota. The 12 passing intent records were preserved without rerunning them. Intent 2 was retried and received a provider rate-limit response. Twelve failed intents remain pending. The original 25-intent report remains unchanged.

Groq returned 0 remaining requests out of 100, Retry-After 864 seconds, and a request-reset header of 24h0m0s. The retry was paused after saving its checkpoint. The wrapper honors Retry-After and the runner records rate headers, waits at least 90 seconds between intents, and pauses when a quota wait exceeds five minutes. See [retry progress](../evals/results/retry-progress.json) and the preserved before-retry.json artifact. No improved success score is claimed.

Resume the saved remaining intents with EVAL_RESUME=1, EVAL_COUNT=25, EVAL_CONCURRENCY=1, EVAL_INTENT_SPACING_MS=90000 and EVAL_BASE_URL=https://twiggy-genie-k3lg.onrender.com, then run npm.cmd run eval. Leave EVAL_RETRY_FAILED unset during resume. The previously retried intent 2 remains blocked in this checkpoint and can be retried separately after quota is restored.

Latest quota check at 2026-12-25T18:47:56.581Z again returned a rate limit for intent 2. The production response retained Groq headers showing 0/100 requests remaining and Retry-After of 864 seconds. The provider cooldown is still active, so this does not establish a fresh upstream quota reading. The request-reset header was 24h0m0s. The earliest suggested retry is 2026-12-25T19:00:19.332Z. This time does not guarantee enough quota for a full intent. All 12 original passing records were verified unchanged. Twelve other failed intents remain unattempted in this retry, and intent 2 remains blocked. The recorded overall score remains 12/25 (48%).
