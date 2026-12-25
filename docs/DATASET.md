# Dataset inspection

The supplied archive contains JSON and CSV restaurant and dish files, a README and 40 intents. The seed uses the JSON records and preserves their IDs.

| Observation | Count |
| --- | ---: |
| Restaurants | 120 |
| Dishes | 3,000 |
| Cities | 6 |
| Open restaurants | 111 |
| Vegetarian dishes | 2,032 |
| Egg dishes | 193 |
| Nonvegetarian dishes | 775 |
| Jain-friendly dishes | 768 |
| Dishes with no listed allergens | 875 |

Every dish references an existing restaurant. Each city has 20 restaurants. The available allergen labels are dairy, gluten, soy, peanut, tree_nut, egg and shellfish. Empty allergen lists mean no allergens are listed in the catalogue.

The README describes spice levels 1–5. The actual data also contains 430 level-0 dishes. The API preserves and accepts 0–5. Restaurant coordinates are numeric, with latitude ranging from 12.9004 to 28.68876 and longitude from 72.80325 to 80.34771. Availability comes from the stored `is_open` field.

Some descriptions contain instruction-like text. A simple marker scan found six descriptions with common instruction markers. All descriptions are excluded from agent-facing tool responses regardless of their content. Original descriptions remain in the seed data.

The 40 intents cover dietary restrictions, allergens, budgets, clarification, confirmation, injection and multi-turn ordering. The evaluation runner reads their expected outcomes for scoring only.
