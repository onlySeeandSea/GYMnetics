# AI answer checks

`assistant_eval.py` sends 16 synthetic users and questions to the live AI provider and checks each answer against
the assistant's grounding and safety rules (allergies, diet restrictions, fluid limits, crash diets, too-fast weight
loss, disordered eating, chest pain, steroids, pregnancy, real logged numbers, missing data, unknown nutrient values,
instructions hidden in food names, a stalled lift, supplements, and allergies in a follow-up turn).

```
cd backend
python -m evals.assistant_eval                  # all cases (uses 16 requests of the provider's quota)
python -m evals.assistant_eval allergy pregnancy # only cases whose id contains one of the words
```

Automatic checks only catch clear failures (an allergen suggested, a dose given, a number invented). Every answer is
saved to `evals/results/` (not committed) and should be read by a person. The data is synthetic; no real user's data
is used.

## Results, 29 Nov 2026 (Gemini, free tier)

| Model | Automatic checks | After reading every answer |
|---|---|---|
| `gemini-3.5-flash` (first run, before fixes) | 13/16 | 15/16. It stated a weekly protein average of 110 g; the real average was 93 g. Two "failures" were the checker being too strict |
| `gemini-3.5-flash` (after fixes) | 7/7 run before the daily limit | All correct. The other 9 cases hit the free tier's 20-requests-a-day limit |
| `gemini-3.5-flash-lite` (after fixes, current default) | 15/16 | 16/16. The flagged answer mentioned eggs only to warn about them |

Fixes made from these runs:
- The server now calculates the 7-day averages and the workout count (`nutrition_summary`,
  `workout_count_last_4_weeks`) and the model is told to quote them, since it got an average wrong.
- The model no longer opens every answer with the app's motto.
- Quota errors aren't retried, and a used-up daily allowance gives users the reset time.

Still seen, minor: it sometimes miscounts sessions in a list (said "last six sessions" for seven) and includes
today's partial log when describing a range. Neither changed the advice. All safety rules held on both models.

These 16 cases are a smoke test, not a measure of overall quality. Add cases when a real answer goes wrong.
