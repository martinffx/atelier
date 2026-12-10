# Antigravity CLI (`agy`) Harness Support

## Problem

Atelier's CLI configures `claude`, `opencode`, and `codex` through a static harness-adapter registry, but developers using Antigravity CLI (`agy`) must manually create and maintain Atelier's four subagents (`sentinel`, `oracle`, `architect`, `keymaker`), manage their session model in `~/.gemini/antigravity-cli/settings.json`, and miss user-level `agy` instruction files during the `convention-sources` walk.

Developers using `agy` need the same `init`, `update`, and `remove` workflow as Atelier's other harnesses, without altering unrelated `agy` preferences or other configured harnesses.

## Scope

**In scope:**
- Add `agy` as a fourth registered harness (`atelier init|update|remove --harness agy`, both interactive and `--yes`).
- Target the standard Antigravity account as a single provider (`google`) with a Gemini-only model catalog (custom model entry remains supported).
- Generate and remove Atelier's four custom agents at `~/.gemini/config/agents/{sentinel,oracle,architect,keymaker}.md`, enforcing read-only vs write access (`sentinel`, `oracle`, `architect` exclude `write_file` and `edit_file` and run commands in `sandbox`; `keymaker` retains full tools).
- Merge only `$schema` and `model` into `~/.gemini/antigravity-cli/settings.json`, preserving all unrelated user keys on `update` and cleaning up only Atelier-managed keys on `remove`.
- Add an `Antigravity (agy)` row (`~/.gemini/AGENTS.md`, `~/.gemini/config/AGENTS.md`) to `skills/code-subagents/references/convention-sources.md`.
- Update documentation (`README.md`, `CONTEXT.md`) and `package.json` keywords for `agy`.

**Out of scope:**
- `code-retro` session transcript extraction for `agy` (deferred to a stacked follow-up spec and branch).
- BYOK `modelProvider: "gemini"` API-key configuration.
- Partner Claude models in `agy`'s built-in model catalog (still accessible via custom model entry).
- Managing `agy` execution mode (`agentMode`), tool permissions (`toolPermission`, `permissions`), terminal sandbox (`enableTerminalSandbox`), or built-in slash commands in `settings.json`.
- Adding `GEMINI.md` handling to `atelier-setup` (repositories standardize on `AGENTS.md`).
- Skill installation (managed separately by `npx skills`; `agy` discovers `~/.agents/skills/` natively).

## User Stories

- **US-1: Initialize `agy` harness** — Priority: `must`
  - As a developer using Antigravity CLI, I want to run `atelier init --harness agy` (interactively or with `--yes`), so that Atelier installs its four subagents and configures my session model without touching other harnesses or unrelated `agy` settings.
  - Given no existing `agy` config, when I run `atelier init --harness agy --yes`, then `~/.gemini/config/agents/{sentinel,oracle,architect,keymaker}.md` are created, `$schema` and `model` are merged into `~/.gemini/antigravity-cli/settings.json`, and an `agy` section is saved in `~/.atelier/config.json`.
  - Given an existing `~/.gemini/antigravity-cli/settings.json` containing user keys such as `trustedWorkspaces` and `agentMode`, when I initialize `agy`, then those keys remain untouched.
  - Given interactive `atelier init --harness agy`, when prompted, then I pick a Gemini session model (searchable, with custom input allowed), its session effort, and a tier (`inherit`, `flash_lite`, `flash`, `pro`) for each of the four agents without redundant per-agent thinking prompts.

- **US-2: Update `agy` configuration** — Priority: `must`
  - As a developer, I want to run `atelier update --harness agy`, so that I can change my session model, effort, or subagent tiers and regenerate `agy` files without affecting other configured harnesses.
  - Given a saved `agy` config (including a custom session model), when I run `atelier update --harness agy`, then my saved selections are preselected, updating them rewrites `~/.gemini/antigravity-cli/settings.json` and the four agent files, and other harness files remain untouched.
  - Given repeated `mergeHarnessConfig` runs with the same config, then `~/.gemini/antigravity-cli/settings.json` output is identical (idempotent).

- **US-3: Remove `agy` cleanly** — Priority: `must`
  - As a developer, I want to run `atelier remove --harness agy`, so that Atelier deletes only the files and keys it manages while preserving my custom `agy` settings and custom agents.
  - Given `agy` configured alongside user keys in `settings.json` and a custom agent `~/.gemini/config/agents/custom.md`, when I run `atelier remove --harness agy`, then only the four Atelier agent files are deleted, `custom.md` remains, only Atelier's `$schema` and `model` are removed from `settings.json`, and the `agy` section is removed from `~/.atelier/config.json`.
  - Given `settings.json` contains only Atelier's `$schema` and `model` and `~/.gemini/config/agents/` contains only Atelier agents, when I run `atelier remove --harness agy`, then `settings.json` is deleted and the empty `agents/` directory is removed.

- **US-4: Enforce read-only vs write subagent roles** — Priority: `must`
  - As a developer, I want Atelier's read-only agents (`sentinel`, `oracle`, `architect`) to be prevented from editing files in `agy` while `keymaker` retains full write access, so `agy` matches Atelier's delegation contract.
  - Given generated `agy` agent files, then all four set `subagent: true` and `mainAgent: false`.
  - Given generated `sentinel.md`, `oracle.md`, and `architect.md`, then frontmatter sets `tools: [read_file, run_command, search_web, send_message]` (excluding `write_file` and `edit_file`) and `commandExecutionPolicy: sandbox`.
  - Given generated `keymaker.md`, then frontmatter omits `tools` so `keymaker` retains full editing and execution tools.

- **US-5: Include `agy` in `convention-sources`** — Priority: `should`
  - As a developer using Atelier skills in `agy`, I want `convention-sources` to check `agy`'s global `AGENTS.md` locations, so subagents receive my user-level rules.
  - Given `skills/code-subagents/references/convention-sources.md`, then the user-level sources table includes an `Antigravity (agy)` row listing `~/.gemini/AGENTS.md` and `~/.gemini/config/AGENTS.md`.

## Constraints

- Use the existing TypeScript + Bun toolchain (`bun run build`, `bun run typecheck`, `bun test`); add no new runtime dependencies.
- Keep `HarnessAdapter` (`src/types.ts`), `src/registry.ts`, `src/utils/config.ts`, `src/commands/*`, and the existing adapters (`claude.ts`, `codex.ts`, `opencode.ts`) unchanged.
- Global-only installation rooted at `homedir()`, matching `claude` and `codex`.
- Adapters perform their own file I/O (active-installer pattern) and are tested in isolation against temporary directories.
- Backward-compatible with existing `~/.atelier/config.json` files (adding an optional `agy` section requires no config migration).

## Context

### Existing Atelier Architecture

- `src/constants.ts` defines the `Harness` tuple; `src/types.ts` derives the `Harness` union from it and defines `HarnessAdapter`.
- `src/adapters/index.ts` registers adapters into `src/registry.ts`.
- `src/commands/{init,update,remove}.ts` are generic single-harness orchestrators that dispatch through `getAdapter(harness)` and `resolveBasePath(harness)`.
- `src/services/paths.ts` returns `homedir()` from `resolveBasePath` for every harness except `opencode`, which cleanly roots both `~/.gemini/antigravity-cli/` and `~/.gemini/config/`.
- `src/utils/config.ts` builds the top-level Zod schema dynamically from `listAdapters()` and loops over `Harness` for configured-harness detection and legacy checks.
- `agents/{sentinel,oracle,architect,keymaker}.md` hold the four agnostic `Agent Template`s (`name`, `description`, body), loaded via `readTemplate` in `src/utils/templates.ts`.
- `src/utils/thinking.ts` already defines Gemini 4 thinking tiers (`gemini-4-carbon`: `low|medium|high`; `gemini-4-neon` and `gemini-4-hydrogen`: `low|medium|high|xhigh`) and recommendations (`session: medium`), currently gated inside `if (harness === 'opencode')`.

### Antigravity CLI (`agy`) Runtime Behaviour

- **`~/.gemini/antigravity-cli/settings.json`:**
  - Verified against `agy -p "/effort" --output-format json --settings ...` and `https://antigravity.google/schemas/v1/settings.json`:
  - `"model"` must be the **exact display label** listed by `agy models` (for example `"Gemini 4 Neon (Medium)"`). Passing a CLI ID (`"gemini-4-neon-medium"`) or a bare model name (`"Gemini 4 Neon"`) is ignored and falls back to the default model with a warning.
  - Effort is encoded in the model label; there is no separate `effort` or plan-mode effort key in `settings.json`.
  - Gemini models exposed by `agy models`:
    - `gemini-4-neon` → `Gemini 4 Neon (Low|Medium|High|XHigh)` (default effort: `Medium`)
    - `gemini-4-carbon` → `Gemini 4 Carbon (Low|Medium|High)` (default effort: `Medium`)
    - `gemini-4-hydrogen` → `Gemini 4 Hydrogen (Low|Medium|High|XHigh)` (default effort: `Medium`)
    - `gemini-pro-orchestrator-neon` / `gemini-pro-orchestrator` / `gemini-pro-orchestrator-argon` → `Orchestrator (Neon|Carbon|Argon)` (`adjustable: false`)
  - `"$schema": "https://antigravity.google/schemas/v1/settings.json"` is supported and preserved by `agy`.
- **Custom subagents (`~/.gemini/config/agents/<name>.md`):**
  - Antigravity discovers global custom agents at `~/.gemini/config/agents/<name>.md` (or `<name>/agent.md`). Flat `<name>.md` matches Atelier's other adapters.
  - Supported YAML frontmatter fields: `name`, `description`, `model` (`"inherit" | "flash_lite" | "flash" | "pro"` — no per-agent `effort` field), `mainAgent` (boolean, default `true`), `subagent` (boolean, default `true`), `tools` (allowlist; omitting grants all tools; `send_message` is always included), and `commandExecutionPolicy` (`"sandbox" | "off" | "auto" | "eager"`).
  - `agy` has no standalone grep/find/list tool, so read-only agents need `run_command` to inspect files and git state; excluding `write_file` and `edit_file` blocks file edits while keeping exploration functional.
- **Global rules:** Antigravity automatically loads `~/.gemini/AGENTS.md` and `~/.gemini/config/AGENTS.md`.

### Research Mapping

| Concern | Existing solution | Decision | Current requirement |
|---------|-------------------|----------|---------------------|
| Harness list & CLI validation | `src/constants.ts`, `src/atelier.ts`, `src/utils/errors.ts` | modify | Add `'agy'` to `Harness` and update CLI description |
| Adapter registry & commands | `src/registry.ts`, `src/commands/{init,update,remove,utils}.ts` | reuse | Generic single-harness `init`, `update`, and `remove` orchestration works unchanged |
| Adapter registration | `src/adapters/index.ts` | modify | Register and export `agyAdapter` |
| `agy` adapter | None (`claude.ts`, `codex.ts`, `opencode.ts` handle other harnesses) | new | Translate the 4 agent templates to `~/.gemini/config/agents/*.md` and merge `$schema` + `model` in `~/.gemini/antigravity-cli/settings.json` |
| Persisted config & migrations | `src/utils/config.ts` | reuse | Dynamically composes Zod schema from registered adapters and loops over `Harness` |
| Config schema & types | `src/utils/schemas.ts`, `src/types.ts` | modify | Add `AGY_AGENT_MODELS`, `AgyConfigSchema`, `AgyConfig`, and include it in `HarnessSection` |
| Base path resolution | `src/services/paths.ts` | reuse | `resolveBasePath('agy')` already returns `homedir()`, rooting both `.gemini/antigravity-cli/` and `.gemini/config/` |
| Thinking capabilities & recommendations | `src/utils/thinking.ts` | modify | Widen Gemini 4 checks in `thinkingChoices` from `'opencode'` to `'opencode' \| 'agy'` |
| Interactive model/thinking prompts | `src/services/prompt.ts` | modify | Export existing `modelSource` and `promptThinking` helpers for `agyAdapter.promptSection` |
| Agent templates & loader | `agents/*.md`, `src/utils/templates.ts` | reuse | `readTemplate` already provides `{ name, description, body }` for all 4 templates |
| User-level convention sources | `skills/code-subagents/references/convention-sources.md` | modify | Add `Antigravity (agy)` row (`~/.gemini/AGENTS.md`, `~/.gemini/config/AGENTS.md`) |
| Docs & package metadata | `README.md`, `CONTEXT.md`, `package.json` | modify | Document `agy` harness, defaults, and CLI keywords |

## Architecture

### Module Structure & Seams

The design places all `agy`-specific behaviour in one deep module (`src/adapters/agy.ts`) behind the existing `HarnessAdapter` seam, keeping `promptForSimpleModels`, `HarnessAdapter`, `Registry`, `config.ts`, and `commands/*` unchanged.

- **`src/adapters/agy.ts` (new `Adapter`):**
  - **Pure logic:**
    - Gemini session model catalog (`AGY_MODELS`) and `(model, build_thinking) -> label` translation for `settings.json` (passthrough for custom strings).
    - Subagent tier defaults (`sentinel: 'flash_lite'`, `oracle: 'pro'`, `architect: 'flash'`, `keymaker: 'flash'`) and YAML frontmatter rendering (JSON-quoted `description`, `mainAgent: false`, `subagent: true`, read-only `tools` + `commandExecutionPolicy: sandbox` for non-writable agents).
  - **Prompt seam (`promptSection`):**
    - Reuses exported `modelSource` (searchable session picker) and `promptThinking` (session effort) from `src/services/prompt.ts`.
    - Prompts each of the four agents with a 4-item `list` picker over `AGY_AGENT_MODELS` (`inherit`, `flash_lite`, `flash`, `pro`), marking each role's default `(recommended)` and omitting per-agent thinking prompts.
  - **Effectful edge (file I/O):**
    - Reads, merges, and cleans `~/.gemini/antigravity-cli/settings.json` (`$schema` + `model` only).
    - Writes and removes `~/.gemini/config/agents/{sentinel,oracle,architect,keymaker}.md` and removes the `agents/` directory if empty.

### Domain Model

Uses Atelier's established `CONTEXT.md` terminology:
- **Harness:** `agy`
- **Provider:** `google` (reuses `'google'` in `Provider`)
- **Session Model:** concrete Gemini model ID (default: `gemini-4-neon`)
- **Session Thinking:** `build_thinking` (default: `medium`; no `plan_thinking`, matching Claude's single-session-effort model)
- **Agent / Subagent model:** fixed tier (`inherit | flash_lite | flash | pro`), no per-agent `thinking`
- **AtelierConfig:** optional `agy` section in `~/.atelier/config.json`
- **HarnessConfig:** `~/.gemini/antigravity-cli/settings.json`

### External Seams & Testing Seams

- **External seams (parse, don't validate):**
  1. `~/.atelier/config.json` → parsed at `readConfig`/`validateConfig` via `AgyConfigSchema` (rejects invalid agent tiers and unsupported session thinking levels).
  2. `~/.gemini/antigravity-cli/settings.json` → parsed inside `agy.ts`; malformed JSON throws `HarnessConfigError` (same contract as `claude.ts`).
  3. CLI `--harness` flag → validated against `Harness` in `init.ts` and `commands/utils.ts`.
- **Testing seams:**
  - `src/adapters/agy.test.ts` (new): exercises `agyAdapter` through `HarnessAdapter` (`defaultSection`, `modelsForProvider`, `promptSection` with stubbed `inquirer`, `fileList`, `mergeHarnessConfig`, `installAgents`, `remove`) using isolated temp directories, asserting exact file contents, idempotency, user-setting preservation, and error handling.
  - Existing tests updated for the fourth harness: `src/adapters/index.test.ts`, `src/services/paths.test.ts`, `src/commands/init.test.ts`, `src/commands/update-remove.test.ts`, `src/utils/config.test.ts`, and `src/adapters/model-settings.test.ts` (checking `agy` session model and agent tier invariants).

### Existing Modules Grown

No god modules are touched (`src/adapters/opencode.ts` and `src/adapters/claude.ts` are untouched).

| Module | Current lines | What it gains |
|--------|---------------|---------------|
| `src/constants.ts` | 3 | `'agy'` entry in `Harness` tuple |
| `src/adapters/index.ts` | 10 | Import, `registerAdapter(agyAdapter)`, re-export (+3 lines) |
| `src/atelier.ts` | 40 | Mention `agy` in CLI description (1 line edited) |
| `src/utils/schemas.ts` | 51 | `AGY_AGENT_MODELS`, `AgyAgentSchema`, `AgyConfigSchema` (+12 lines) |
| `src/types.ts` | 53 | `AgyConfig` export and `HarnessSection` union member (+2 lines) |
| `src/utils/thinking.ts` | 130 | Include `'agy'` in Gemini 4 `thinkingChoices` branch (+2 lines) |
| `src/services/prompt.ts` | 171 | `export` on existing `modelSource` and `promptThinking` (0 logic lines) |
| `skills/code-subagents/references/convention-sources.md` | 55 | 1 table row for Antigravity (`agy`) |

## API Design

No HTTP endpoints or event contracts apply. The CLI adds `agy` as a valid `--harness` value for `init`, `update`, and `remove`, and `HarnessAdapter` stays unchanged.

### `agyAdapter` Contract

| Method | Behaviour |
|--------|-----------|
| `name` | `'agy'` |
| `configSchema` | `AgyConfigSchema` |
| `defaultSection()` | `{ provider: 'google', default_model: 'gemini-4-neon', build_thinking: 'medium', agents: [sentinel: 'flash_lite', oracle: 'pro', architect: 'flash', keymaker: 'flash'] }` |
| `modelsForProvider()` | `['gemini-4-neon', 'gemini-4-carbon', 'gemini-4-hydrogen', 'gemini-pro-orchestrator-neon', 'gemini-pro-orchestrator', 'gemini-pro-orchestrator-argon']` |
| `promptSection(prompt, section)` | Search picker for `default_model` (`modelSource`) → list picker for session `build_thinking` (`promptThinking`, label `'session'`, `session: true`) → 4-item `list` picker over `AGY_AGENT_MODELS` per agent (`AGENT_NAMES`) |
| `fileList(basePath)` | `[~/.gemini/antigravity-cli/settings.json, ~/.gemini/config/agents/{sentinel,oracle,architect,keymaker}.md]` |
| `mergeHarnessConfig(section, basePath)` | Merges `$schema` and formatted `model` into `~/.gemini/antigravity-cli/settings.json`, preserving all other keys |
| `installAgents(section, basePath)` | Writes `~/.gemini/config/agents/{sentinel,oracle,architect,keymaker}.md` |
| `remove(section, basePath)` | Deletes the four Atelier agent files, removes `~/.gemini/config/agents/` if empty, deletes `$schema` (only when equal to Atelier's schema URL) and `model` from `~/.gemini/antigravity-cli/settings.json`, and deletes `settings.json` only if empty |

### Error Handling

- Invalid `agy` config or unsupported `build_thinking` → `InvalidConfigError` (via `validateConfig`).
- Malformed `~/.gemini/antigravity-cli/settings.json` → `HarnessConfigError`.
- Filesystem failures (`mkdirSync`, `writeFileSync`, `rmSync`, `rmdirSync`) → `FileWriteError`.

## Data Model

### `AtelierConfig` (`~/.atelier/config.json`)

Adds an optional `agy` section validated by `AgyConfigSchema` (no migration needed):

```ts
export const AGY_AGENT_MODELS = ['inherit', 'flash_lite', 'flash', 'pro'] as const;

const AgyAgentSchema = z.object({
  template: z.enum(AGENT_NAMES),
  name: z.enum(AGENT_NAMES),
  model: z.enum(AGY_AGENT_MODELS),
});

export const AgyConfigSchema = z.object({
  provider: z.string().optional(),
  default_model: z.string().min(1),
  build_thinking: ThinkingSchema.optional(),
  agents: z.array(AgyAgentSchema).min(1),
}).superRefine((config, ctx) => checkThinking('agy', config, ctx));
```

- `AgyAgentSchema` omits `thinking`, making unsupported per-agent thinking unrepresentable.
- `thinkingChoices('agy', model, true)`:
  - `gemini-4-neon`, `gemini-4-hydrogen` → `['default', 'low', 'medium', 'high', 'xhigh']`
  - `gemini-4-carbon` → `['default', 'low', 'medium', 'high']`
  - `gemini-pro-orchestrator*` and unknown/custom strings → `['default']`

### `HarnessConfig` (`~/.gemini/antigravity-cli/settings.json`)

Atelier manages two keys:
- `"$schema": "https://antigravity.google/schemas/v1/settings.json"`
- `"model"` formatted from `(default_model, build_thinking)`:

| `default_model` | `build_thinking` | Written `"model"` |
|---|---|---|
| `gemini-4-neon` | `low` / `medium` / `high` / `xhigh` | `"Gemini 4 Neon (Low\|Medium\|High\|XHigh)"` |
| `gemini-4-neon` | `default` / `undefined` | `"Gemini 4 Neon (Medium)"` |
| `gemini-4-carbon` | `low` / `medium` / `high` | `"Gemini 4 Carbon (Low\|Medium\|High)"` |
| `gemini-4-carbon` | `default` / `undefined` | `"Gemini 4 Carbon (Medium)"` |
| `gemini-4-hydrogen` | `low` / `medium` / `high` / `xhigh` | `"Gemini 4 Hydrogen (Low\|Medium\|High\|XHigh)"` |
| `gemini-4-hydrogen` | `default` / `undefined` | `"Gemini 4 Hydrogen (Medium)"` |
| `gemini-pro-orchestrator-neon` | `default` / `undefined` | `"Orchestrator (Neon)"` |
| `gemini-pro-orchestrator` | `default` / `undefined` | `"Orchestrator (Carbon)"` |
| `gemini-pro-orchestrator-argon` | `default` / `undefined` | `"Orchestrator (Argon)"` |
| Custom string | `default` / `undefined` | Passed through verbatim |

### Generated Agent Files (`~/.gemini/config/agents/<name>.md`)

Read-only agents (`sentinel`, `oracle`, `architect`):

```yaml
---
name: sentinel
description: "Read-only codebase scout. ..."
model: flash_lite
mainAgent: false
subagent: true
commandExecutionPolicy: sandbox
tools:
  - read_file
  - run_command
  - search_web
  - send_message
---
<template.body>
```

Writable agent (`keymaker`):

```yaml
---
name: keymaker
description: "Implementer. ..."
model: flash
mainAgent: false
subagent: true
---
<template.body>
```

## Trade-offs

- **Chosen — Adapter-owned `promptSection` reusing `modelSource` & `promptThinking`:** Smallest change to existing modules (no new logic in `prompt.ts`, no changes to `HarnessAdapter` or other adapters), keeps all `agy` tier and label logic localized in `src/adapters/agy.ts`, and presents a 4-option `list` picker for subagent tiers with no redundant thinking prompts.
- **Rejected — Parameterize `promptForSimpleModels` with `agentModels` / `agentThinking`:** Accretes `agy`-only options onto a shared helper and forces fuzzy search onto a 4-item enum.
- **Rejected — Add capability metadata to `HarnessAdapter`:** Requires changing `HarnessAdapter` and all three existing adapters for a tier split only `agy` has today (speculative abstraction).

### Known Limitations

- **`settings.json` label coupling:** `agy` matches `"model"` by exact display label. If Antigravity renames a display label in a future release, `agy` falls back to its default with a warning until Atelier's label map is updated (custom model entry works in the meantime).
- **Read-only tool allowlist:** `sentinel`, `oracle`, and `architect` include `run_command` under `commandExecutionPolicy: sandbox` because `agy` has no standalone grep/find/list tool; file edits are blocked by excluding `write_file` and `edit_file`. Because Antigravity docs note that an unmapped tool name in `tools` can hang a subagent, implementation must smoke-test generated agents in `agy`.
- **Coarser subagent control:** `agy` custom subagents support only four tiers (`inherit`, `flash_lite`, `flash`, `pro`) and no per-agent effort level.
- **No built-in slash command opt-outs:** `agy` exposes no settings to disable interactive built-ins (`/grill-me`, `/plan`, `/boost`), so Atelier leaves them untouched.
- **Deferred transcript extraction:** `code-retro` support for `agy` session transcripts is deferred to a stacked follow-up spec and branch.

## Open Questions

None. All scope, provider, model catalog, `settings.json`, and architecture decisions are resolved.
