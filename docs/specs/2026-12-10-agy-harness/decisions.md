# Unattended Decisions

## T1 / `src/adapters/agy.ts`: `keymaker.md` must declare explicit writable `tools` allowlist in `agy`

- **Answer:** Define `WRITABLE_TOOLS = ['read_file', 'write_file', 'edit_file', 'run_command', 'search_web', 'send_message'] as const` in `src/adapters/agy.ts`, emit `tools:` with `WRITABLE_TOOLS` (still omitting `commandExecutionPolicy`) for `keymaker`, update `src/adapters/agy.test.ts` to assert those tools and `commandExecutionPolicy: undefined`, and update `README.md` to document `keymaker`'s explicit write-enabled `tools` allowlist.
- **Why:** Live `agy` smoke testing showed that omitting `tools` excludes `write_file`, `edit_file`, and `run_command` (even with `commandExecutionPolicy: auto`), contradicting US-4 (`design.md:14,45-49`); emitting the verified 6-tool allowlist fulfills US-4 without altering `HarnessAdapter`, `AgyConfigSchema`, `settings.json`, or `CONTEXT.md`.
- **Source:** Loop batch 1
