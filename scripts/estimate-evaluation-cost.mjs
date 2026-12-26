import {readFile} from 'node:fs/promises';

// USD per million tokens, from the linked Groq model pricing pages.
const prices = {
  'openai/gpt-oss-20b': {input: 0.17, cached: 0.09, output: 0.36},
  'openai/gpt-oss-120b': {input: 0.33, cached: 0.17, output: 0.71},
  'qwen/qwen3.8-27b': {input: 0.80, cached: 0.80, output: 4.00},
};
const data = JSON.parse(await readFile(process.argv[2], 'utf8'));
let lower = 0, upper = 0, unknown = 0;
for (const result of data.results) {
  const models = [...new Set((result.providerAttempts ?? [])
    .filter(a => a.status >= 200 && a.status < 300).map(a => a.model))];
  if (!models.length || models.some(m => !prices[m])) {
    if (result.usage?.length) unknown++;
    continue;
  }
  for (const usage of result.usage ?? []) {
    const input = usage.inputTokens ?? 0;
    const cached = usage.inputTokenDetails?.cacheReadTokens ?? 0;
    const output = usage.outputTokens ?? 0;
    const costs = models.map(m => {
      const p = prices[m];
      return ((input - cached) * p.input + cached * p.cached + output * p.output) / 1e6;
    });
    lower += Math.min(...costs);
    upper += Math.max(...costs);
  }
}
console.log(JSON.stringify({currency:'USD',recordedUsageLower:lower,recordedUsageUpper:upper,
  resultsWithUnknownPricing:unknown, note:'Estimated recorded usage only. Mixed-model results use a range. Unreported usage and provider billing are excluded.'}, null, 2));
