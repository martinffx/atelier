# Decisions

## F1: Mixed Bedrock merge destroyed a custom region

- **Answer:** Write Bedrock `region: us-east-1` only when no existing region is set; preserve an existing custom region during merge and removal, with a merge-then-remove lifecycle test.
- **Why:** `plan.json` T4 requires custom regions to be preserved and `design.md` US-3 requires Atelier to preserve user configuration; the old write overwrote `eu-west-1`.
- **Source:** Finish review round 1

## F2: `openCodeModels` has no external production callers

- **Answer:** Keep the export and its direct tests, and record an intentional `review-decision` comment above the function.
- **Why:** `design.md` module contracts include `openCodeModels` and `plan.json` T1 requires selected-model ordering coverage. Changing the export would change the approved module contract.
- **Source:** Finish review round 1

## F4: Duplicate `guardProvider` test in adapter tests

- **Answer:** Remove the adapter copy and its import; keep the coverage in `src/services/prompt.test.ts`.
- **Why:** The adapter test repeated the service assertion exactly, and the prompt-service test already preserves coverage.
- **Source:** Finish review round 1
