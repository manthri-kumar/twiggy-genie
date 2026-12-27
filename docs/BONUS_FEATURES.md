# Bonus feature verification

Verified on production commit `11c3aa33d3114b5b4399e1243142ad41ed860b84`.

| Feature | Evidence | Result |
| --- | --- | --- |
| Voice ordering | Playwright browser journey injected the browser SpeechRecognition interface, captured `mujhe dosa chahiye`, and submitted it through the Genie composer. | Pass |
| Hinglish ordering | Hinglish detection is part of the agent path and deterministic recovery replies in Hinglish while preserving exact dish, price, safety and confirmation wording. | Implemented; live LLM language quality remains provider-dependent |
| Group ordering | Production API: create invitation (201), public invite (200), join (200), add official dish D0001 (200), owner checkout (200). | Pass |
| Time-aware recommendations | Production `/api/recommendations/context` returned `timeOfDay=breakfast` and six official catalogue items. | Pass |
| Weather-aware recommendations | Open-Meteo is called with the confirmed coordinates. The production run returned no weather payload, so the UI displayed “Current weather unavailable” and did not fabricate conditions. | Integration pass; live weather unavailable in this run |

The group path only accepts official catalogue dish IDs and moves items into the normal guarded cart and preview flow. It does not alter the official dataset or bypass diet, allergen, restaurant, city or confirmation checks.

## Regression status

- `npm.cmd run typecheck`: pass
- `npm.cmd run lint`: pass
- `npm.cmd run build`: pass
- Focused production Playwright bonus journey: 3/3 pass
- Focused production group/recommendation API journey: 6/6 HTTP checks pass
- Full backend suite could not start on this Windows host because `mongodb-memory-server` exits with Windows status `3221225477` before tests run; this is recorded as an environment failure, not a passing test result.

The previous official evaluation evidence remains unchanged. No fresh Groq evaluation was started because the last recorded Groq quota was exhausted and there is no quota-status endpoint; retrying would consume another request without adding reliable evidence.
