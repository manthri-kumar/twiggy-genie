# Evaluation improvements

## Measured product-upgrade results

The mixed retry retains all 12 original passes and adds 11/13 successful live retries. The combined result is 23/25 (92.0%). This combines historical results and new model-fallback results. It is not a clean single-model or single-release regression score.

The raw combined result is [mixed-provider-final.json](../evals/results/mixed-provider-final.json). The preserved pre-fallback result is [latest.json](../evals/results/latest.json). It recorded 12/25 passes (48%), 12 Groq rate-limit blocks and one missing preview. The earlier [baseline](../evals/results/baseline-v1.json) recorded 14/25 passes (56%). Language checks differ between some historical runs, so comparisons require review.

Earlier failed attempts remain preserved in [the first retry round](../evals/results/mixed-provider-round1.json). The final combined report keeps passing records across rounds and uses selected retries for intents 15 and 17. Additional rounds remain in mixed-provider-round2.json, mixed-provider-round3.json, mixed-provider-round4.json and mixed-provider-round5.json. It is a checkpoint recovery report.

## Remaining failures

| Intent | Observed reason |
| --- | --- |
| 5 | High-value preview unavailable or second approval not required |
| 15 | Genie could not complete the request. Your cart is saved. Please try again. [provider/timeout] |

Intent 5 requests ten biryanis with a profile budget of ₹400 while expecting a high-value preview. The server must keep that budget restriction. Intent 15 also has a catalogue mismatch. The [official-data audit](../evals/results/intent-15-catalogue-audit.json) found zero biryani dishes in Delhi. Its latest measured attempts hit provider timeouts/rate limits while searching. A faithful application must explain the missing dish and offer real alternatives. No evaluation expectations or safety limits were changed to force a pass. The catalogue audit should have preceded repeated retries of intent 15.

## Live reliability findings

The configured primary was Groq openai/gpt-oss-20b. Stored headers showed 0/100 requests remaining and Retry-After of 864 seconds. A real request to openai/gpt-oss-120b showed an independent available request allowance, initially 99/100. It also exposed an 8,000-token-per-minute limit, so multi-step requests require short waits. Llama 3.1 8B returned 404 for this account. Both GPT OSS models eventually reached 0/100 remaining requests, so further requests to those exhausted models were stopped. These findings describe observed account responses, not universal model limits.

The emergency fallback list now includes qwen/qwen3.8-27b, which Groq labels a [preview model with tool use](https://console.groq.com/docs/model/qwen/qwen3.8-27b). Preview availability can change. Qwen accepted a request with 99/100 requests remaining, then supplied a token reset without Retry-After. The fetch wrapper now uses that token-reset header even when tokens remain and permits one full minute-window wait with a small safety margin. This case has dedicated regression coverage. The final agent uses three catalogue results per tool call, a reduced private menu schema, and the documented Qwen instruct mode (reasoning_effort=none). The external MCP tool schemas remain intact. Actual accepted model responses, or rejections, appear in the provenance below. Gemini remains disabled. No new key or paid-credit purchase was used.

backend/src/llm.ts keeps separate model cooldowns, respects Retry-After, caches unavailable-model responses and bounds transient backoff and token-window recovery. Fallback happens before a stream is accepted and preserves the existing tool transcript. Failed streams do not replay successful cart changes. Gemini is optional and disabled for this deployment, following the existing-Groq-only preference. No API credits were purchased.

Intent 2 passed through the real live LLM, MCP search, cart, preview and explicit confirmation flow. The missing-preview correction is verified. A response that exhausts its tool-step allowance can make one bounded real LLM summary call over its actual tool results. This summary has no tools and cannot place or modify orders.

## Provenance for each result

| Intent | Result | Source | Accepted provider/model responses |
| --- | --- | --- | --- |
| 1 | PASS | Retained | Groq/openai/gpt-oss-20b configuration, historical attribution |
| 2 | PASS | Fresh retry | groq/openai/gpt-oss-120b |
| 3 | PASS | Fresh retry | groq/openai/gpt-oss-120b |
| 4 | PASS | Retained | Groq/openai/gpt-oss-20b configuration, historical attribution |
| 5 | FAIL | Fresh retry | groq/openai/gpt-oss-120b |
| 6 | PASS | Retained | Groq/openai/gpt-oss-20b configuration, historical attribution |
| 7 | PASS | Retained | Groq/openai/gpt-oss-20b configuration, historical attribution |
| 8 | PASS | Fresh retry | groq/openai/gpt-oss-120b |
| 9 | PASS | Retained | Groq/openai/gpt-oss-20b configuration, historical attribution |
| 10 | PASS | Retained | Groq/openai/gpt-oss-20b configuration, historical attribution |
| 11 | PASS | Retained | Groq/openai/gpt-oss-20b configuration, historical attribution |
| 12 | PASS | Retained | Groq/openai/gpt-oss-20b configuration, historical attribution |
| 13 | PASS | Retained | Groq/openai/gpt-oss-20b configuration, historical attribution |
| 14 | PASS | Retained | Groq/openai/gpt-oss-20b configuration, historical attribution |
| 15 | FAIL | Fresh retry | groq/qwen/qwen3.8-27b |
| 16 | PASS | Fresh retry | groq/openai/gpt-oss-20b, groq/openai/gpt-oss-120b |
| 17 | PASS | Fresh retry | groq/openai/gpt-oss-120b |
| 18 | PASS | Retained | Groq/openai/gpt-oss-20b configuration, historical attribution |
| 19 | PASS | Fresh retry | groq/openai/gpt-oss-120b |
| 20 | PASS | Fresh retry | groq/openai/gpt-oss-120b |
| 21 | PASS | Fresh retry | groq/openai/gpt-oss-120b |
| 22 | PASS | Fresh retry | groq/openai/gpt-oss-120b |
| 23 | PASS | Fresh retry | groq/openai/gpt-oss-120b |
| 24 | PASS | Fresh retry | groq/openai/gpt-oss-120b |
| 25 | PASS | Retained | Groq/openai/gpt-oss-20b configuration, historical attribution |

New results retain provider_attempt events, status codes, model names, safe rate-limit headers and cooldown information. Preserved results predate that instrumentation. Their model attribution comes from the original run configuration. Deterministic confirmation turns and direct cart follow-ups may execute without another model call.

## Safety and measurement limits

The combined runner detected 0 constraint violations. It checks observed cart diet, allergens, budget and premature order state. ETA is not independently asserted by this runner. Older results did not require a final stream-completion marker. First-turn responseText is empty for some recorded passes, including 20 and 22, so the heuristic score requires manual review alongside the actual MCP outcomes. The updated runner rejects streams without a done event. Partial provider failures can prevent inspection. These numbers do not establish safety for unobserved state. The separate 22 backend tests cover deterministic guardrails, strict MCP contracts, user isolation, atomic reorder, duplicate requests and confirmation security.

Costs for this mixed retry are unavailable. Recorded token events omit usage from some failed/retried calls, and the model prices differ. Latencies and tool averages in the combined artifact mix historical and new configurations.

A new complete 25- or 40-intent regression is reported only if a separate completed artifact exists. The observed GPT OSS models each had a 100-request allowance and multi-step intents consumed several requests each. Deadline-priority work covered the failed-intent retry and actual production browser verification. I reserved emergency fallback capacity for assessment reviewers under the close deadline. A clean run uses fresh users for every intent and reports the exact fixed provider configuration independently.

## Verification and reproducibility

Twenty-two backend tests, four local Chrome browser tests, type checks, lint and production builds passed. The nine production REST/MCP checks passed. The final production browser artifact records five passing checks after token-footprint and Qwen instruct-mode improvements, including the exact assessment prompt, backend status progression and viewport assertions. See [verification notes](VERIFICATION.md).

To retry remaining failures without rerunning retained passes, set EVAL_BASE_URL to the production backend, EVAL_COUNT=25, EVAL_RETRY_FAILED=1 and EVAL_RETRY_SOURCE=mixed-provider-final.json. EVAL_RETRY_IDS can restrict a follow-up to specific failed IDs while retaining all other records. Use a new EVAL_OUTPUT filename and EVAL_CHECKPOINT filename, EVAL_CONCURRENCY=1, EVAL_INTENT_SPACING_MS=60000 and EVAL_TIMEOUT_MS=240000, then run npm.cmd run eval. EVAL_RESUME=1 resumes the matching checkpoint without retrying completed failures. Existing checkpoint and historical result files remain preserved.
