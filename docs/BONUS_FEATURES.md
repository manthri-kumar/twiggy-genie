# Bonus feature verification

Verified on production commit `6377394c20faf35546786f64f9807a7853f459b3`.

The latest normal-provider checks are preserved in [normal-hybrid40.json](../evals/results/normal-hybrid40.json) and [hinglish-normal10.json](../evals/results/hinglish-normal10.json). The 40-intent run measured 32/40 overall, with 39 completed, one provider-blocked intent and zero detected constraint violations. All ten normal-provider Hinglish requests returned HTTP 200 without deterministic fallback; the hybrid model list changed as Groq rate-limit headers required it.

| Feature | Evidence | Result |
| --- | --- | --- |
| Voice ordering | Playwright browser journey injected the browser SpeechRecognition interface, captured `mujhe dosa chahiye`, and submitted it through the Genie composer. | Pass |
| Hinglish ordering | Ten diverse requests were executed through authenticated MCP-backed deterministic recovery, including veg, Jain, allergen, budget, quantity, spice and multi-turn cases. | Fallback path verified; live LLM language quality remains provider-dependent |
| Group ordering | Production API: create invitation (201), public invite (200), join (200), add official dish D0001 (200), owner checkout (200). | Pass |
| Time-aware recommendations | Production `/api/recommendations/context` returned `timeOfDay=breakfast` and six official catalogue items. | Pass |
| Weather-aware recommendations | The application client retrieved valid Open-Meteo responses for Bengaluru, Mumbai, Delhi, Hyderabad, Chennai and Pune. Rain conditions change ranking to shorter-prep compatible dishes; clear conditions retain rating ranking. Production browser verification displayed the weather value after the Render-network fallback. | Pass |

The group path only accepts official catalogue dish IDs and moves items into the normal guarded cart and preview flow. It does not alter the official dataset or bypass diet, allergen, restaurant, city or confirmation checks.

## Regression status

- `npm.cmd run typecheck`: pass
- `npm.cmd run lint`: pass
- `npm.cmd run build`: pass
- Focused production Playwright bonus journey: 3/3 pass
- Focused production group/recommendation API journey: 6/6 HTTP checks pass
- Full backend suite: 47/47 passed using the official MongoDB 7.0.14 Windows binary via `MONGOMS_SYSTEM_BINARY`.
- Hinglish fallback regression: 10/10 requests completed through authenticated MCP recovery; unavailable exact dishes correctly requested approval instead of substituting silently.
- Weather retrieval: 6/6 official-city coordinates parsed successfully.

The previous official evaluation evidence remains unchanged. A fresh normal-provider run was completed once Groq returned available rate-limit headers. The deterministic regression remains a separate provider-independent score and is not an LLM-quality score.
