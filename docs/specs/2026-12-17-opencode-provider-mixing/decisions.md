# Decisions

## F1: Mixed Bedrock merge destroyed a custom region

- **Answer:** Write Bedrock `region: us-east-1` only when no existing region is set; preserve an existing custom region during merge and removal, with a merge-then-remove lifecycle test.
- **Why:** F1 narrows the original `design.md` US-2 and `plan.json` T4 unconditional merge wording; `design.md` US-3 supports removal ownership and `plan.json` T4's custom-region-preservation requirement supports the merge half.
- **Source:** Finish review round 1

## F2: `openCodeModels` has no external production callers

- **Answer:** Keep the export and its direct tests, and record an intentional `review-decision` comment above the function.
- **Why:** `design.md` module contracts include `openCodeModels` and `plan.json` T1 requires selected-model ordering coverage. Changing the export would change the approved module contract.
- **Source:** Finish review round 1

## F4: Duplicate `guardProvider` test in adapter tests

- **Answer:** Remove the adapter copy and its import; keep the coverage in `src/services/prompt.test.ts`.
- **Why:** The adapter test repeated the service assertion exactly, and the prompt-service test already preserves coverage.
- **Source:** Finish review round 1

## F9: Claude Agent thinking variants and untested-risk disclosure

- **Answer:** Leave the offered Claude Agent thinking variants and the existing untested-risk disclosure unchanged.
- **Why:** Existing docs and thinking choices support them and `design.md:167` and the README already record the external end-to-end release risk.
- **Source:** Finish follow-up pass

## F10: `init` connect hint commands and string assertions

- **Answer:** Leave `src/commands/init.ts:103-104` connect hint commands and string assertions unchanged.
- **Why:** Confirmed by official OpenCode and Claude Code documentation.
- **Source:** Finish follow-up pass

## F11: Provider gate around Bedrock region removal

- **Answer:** Leave the provider gate around `removeAtelierBedrockRegion` at `src/adapters/opencode.ts:509-511` unchanged (do not make removal unconditional).
- **Why:** Unconditional removal would broaden the agreed removal-ownership contract and requires user approval.
- **Source:** Finish follow-up pass

## F13: Connect hints stay init-only

- **Answer:** Leave `src/commands/update.ts:64-65` unchanged with connect hints init-only.
- **Why:** `design.md:14,40,83,147` and `plan.json` T4 consistently scope hints to `init`, so adding them to update expands approved CLI behavior.
- **Source:** Finish follow-up pass
