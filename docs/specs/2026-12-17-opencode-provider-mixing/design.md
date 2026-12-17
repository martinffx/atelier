# OpenCode Provider Mixing and Claude Agent

## Problem

Atelier's OpenCode harness locks a setup to one provider: the provider prompt seeds all defaults and every slot's model picker searches only that provider's catalog. OpenCode itself supports per-session and per-agent models from different providers and encodes Claude Agent effort as a selector variant (`claude-agent/opus#high`). Today a mixed setup such as Opus via Claude Agent alongside DeepSeek V4.1 Flash via `opencode-go` requires hand-editing, and provider-specific writes (Bedrock region, OpenRouter warming, connect hints) assume the single chosen provider.

Developers using OpenCode need Claude Agent as a first-class provider and need to assign models from different providers to the session and each Atelier subagent through the normal `init` and `update` flow.

## Scope

**In scope:**
- Add `claude-agent` as an OpenCode provider mirroring the Claude harness model catalog and role defaults.
- Make provider selection first-class mixable across the OpenCode session and agent slots, with one searchable picker spanning all providers' models.
- Derive provider-specific behavior (Bedrock `region`, OpenRouter warming, `init` connect hints) from the models actually selected.
- Encode Claude Agent thinking as an OpenCode model selector variant (`#variant`).
- Preserve removal guarantees for mixed configs; add tests and README documentation.

**Out of scope:**
- Other harnesses (Claude, Codex, Antigravity) remain single-provider.
- A shared cross-harness provider abstraction.
- A per-slot provider prompt.
- The session-only `opusplan` alias.
- Installing or upgrading Claude Code.

## User Stories

- **US-1: Claude Agent as an OpenCode provider** — Priority: `must`
  - As an Atelier user on OpenCode, I want to pick Claude Agent and assign Claude models, so that I can run Opus, Sonnet, and Haiku through my Claude Code login.
  - Given the provider prompt, when I select **Claude Agent**, then defaults are session `claude-agent/opus` (medium), sentinel `claude-agent/haiku` (low), oracle `claude-agent/opus` (xhigh), architect `claude-agent/sonnet` (high), keymaker `claude-agent/sonnet` (default), and `plan_thinking` is `high`.
  - Given a slot uses a Claude Agent model with thinking `high`, when Atelier installs, then agent files and `agent.build`/`agent.plan` write `claude-agent/opus#high` with no `effort`/`reasoningEffort` option, and top-level `model` writes `claude-agent/opus`.
  - Given thinking is `default`, then no `#variant` suffix is written.
  - Given a thinking level the model does not support, then config validation rejects it.

- **US-2: Mix providers across slots** — Priority: `must`
  - As an Atelier user, I want every slot's model picker to search all providers' models, so that I can use Opus via Claude Agent and DeepSeek V4.1 Flash via `opencode-go` in one config.
  - Given any slot's model picker, then models from every OpenCode provider appear (IDs prefixed by provider) alongside any saved model; the provider prompt seeds starting defaults only.
  - Given a mixed config, when Atelier installs, then each agent uses its own model's encoding: `#variant` for Claude Agent, `reasoningEffort` for OpenAI-compatible, `effort` for Anthropic, `reasoningConfig` for Bedrock, `reasoning.effort` for OpenRouter, `thinkingConfig.thinkingLevel` for Google.
  - Given any selected model uses `amazon-bedrock/*`, then merge writes `provider.amazon-bedrock.options.region = 'us-east-1'` when no region is already set in `opencode.json`, and an existing custom region is preserved on merge; given no selected model uses Bedrock, Atelier does not write it.
  - Given the session model is `openrouter/*`, then the warming prompt is offered and an enabled flag is written; given the session model is not OpenRouter, warming is not offered and an Atelier-written flag is cleared.
  - Given any slot uses `openai/*` or `claude-agent/*`, then `init` prints the matching connect hint: the existing `opencode auth login --provider openai` hint, or `claude auth login` as the prerequisite followed by `opencode auth login claude-agent`.

- **US-3: Removal preserves mixed user config** — Priority: `must`
  - As an Atelier user, when I run `atelier remove`, Atelier clears only what it wrote.
  - Given a mixed config, then agent files are removed, top-level `model` is cleared only while it still matches `default_model`, Atelier `agent.build`/`agent.plan` entries are stripped while user keys remain, and Bedrock `region`/OpenRouter warming are cleared under the same model-driven and exact-`true` rules as before.

## Constraints

- Claude Agent requires Claude Code 2.1.248 or later installed and signed in (`claude auth login`). It runs where the OpenCode server runs and is unavailable in remote workspaces.
- Model selectors use `provider/model` with an optional `#variant`; OpenCode root `model` retains no variant.
- Existing `~/.atelier/config.json` configs remain valid; `provider` stays a required enum.
- No shared provider abstraction across harnesses yet.

## Context

Atelier's OpenCode adapter (`src/adapters/opencode.ts`) records a required `provider`, seeds a `defaultSection(provider)` from `DEFAULT_MODELS`, and exposes `modelsForProvider(provider)`. `promptSection` passes that provider-scoped catalog to `promptForOpenCodeModels`, which shows searchable pickers for the session model and each agent, then asks thinking levels via `promptThinking`. `installAgents` writes `.opencode/agent/<name>.md`; `mergeHarnessConfig` writes `opencode.json` (top-level `model`, `agent.build`, `agent.plan`, plus Bedrock region and OpenRouter warming when applicable); `remove` strips only Atelier-managed fields.

OpenCode itself resolves models per selector using `provider/model[#variant]`. Claude Agent effort levels are variants (`claude-agent/opus#high`), not request options. Claude Agent model IDs are the aliases `opus`, `sonnet`, `haiku`, `fable`, and `best`, matching the Claude harness catalog. Thinking capability and recommendation tables in `src/utils/thinking.ts` already match bare aliases after `modelId()`, so the existing Opus/Sonnet/Haiku tiers and role recommendations apply unchanged.

### Research

| Concern | Existing solution | Decision | Current requirement |
|---------|-------------------|----------|---------------------|
| Register `claude-agent` | `OPENCODE_PROVIDERS` and `guardProvider`, `Provider`/`OpenCodeProvider` unions, schema enum | modify | Offer Claude Agent as an OpenCode provider |
| Model catalog and defaults | `PROVIDER_MODELS` / `DEFAULT_MODELS` in `opencode.ts`; Claude aliases in `claude.ts` | modify | Mirror Claude harness models and role defaults |
| Thinking tiers and recommendations | `thinkingChoices` / `RECOMMENDED` match bare aliases after `/` | reuse | Existing Opus/Sonnet/Haiku tiers |
| Writing thinking per model | `openCodeThinkingOptions` dispatches on provider prefix | modify | Claude Agent effort is a variant, not an effort option |
| Building model selectors with variants | None; model and thinking written separately | new | Write `claude-agent/opus#high` in agent entries; base ID at root |
| Model picker scope | `promptSection` passes `modelsForProvider(provider)`; `modelSource` appends saved model | modify | Any provider's model per slot; provider seeds defaults |
| Bedrock `region` | Written in `mergeHarnessConfig` and removed in `stripOpenCodeConfig` when `provider === 'amazon-bedrock'` | modify | Write region when any selected model is `amazon-bedrock/*` and no region is set; preserve a custom region |
| OpenRouter warming | Prompted when provider is `openrouter`; written/removed in `mergeHarnessConfig`; legacy `provider.openrouter` skip | modify | Prompt and flag follow the session model being `openrouter/*` |
| Connect hints | `init.ts` prints OpenAI hint when `section.provider === 'openai'` | modify | Hint when any selected model is `openai/*` or `claude-agent/*` |
| Removal | `stripOpenCodeConfig` clears matching `model`, strips Atelier `agent.build`/`agent.plan`, Bedrock region | modify | Same guarantees for mixed configs |
| Schema validation | `OpenCodeConfigSchema` enum plus `checkThinking` per model | modify enum / reuse checks | Mixed model IDs remain valid strings; thinking validated per model |
| Future harness mixing | Other harness adapters are single-provider | out of scope | OpenCode only for now; no shared abstraction yet |

## Architecture

**Modules**
- `src/utils/opencode-models.ts` (new, pure): interprets OpenCode model IDs. Interface: `openCodeModelProvider`, `openCodeModels`, `openCodeUsesProvider`, `openCodeModelSelector`. No I/O, no state. Shared by the adapter, prompt service, and init so provider-prefix rules live in one place.
- `src/utils/thinking.ts` (pure): continues to own thinking choices, recommendations, and per-provider option encoding. Gains the Claude Agent case: `openCodeThinkingOptions` validates thinking and returns `{}` because the selector carries effort.
- `src/adapters/opencode.ts` (adapter): owns the OpenCode catalog and defaults, prompt wiring, and all file I/O (`opencode.json`, agent Markdown, merge/strip/remove). Adds `claude-agent` entries, passes the combined catalog to the picker, writes selectors, and derives provider-specific config from selected models.
- `src/services/prompt.ts`: prompt flow. `guardProvider` accepts `claude-agent`; the warming question follows the chosen session model, not the seed provider.
- `src/commands/init.ts`: prints connect hints from the providers actually used by selected models.
- `src/types.ts`, `src/utils/schemas.ts`: add `claude-agent` to the provider unions and enum.

**Domain model**
- `OpenCodeConfig.provider` is the seed/default provider; each slot holds a base `provider/model` ID plus a separate thinking level. There is no per-slot provider field.
- A selector is an output-only encoding (`provider/model[#variant]`). Atelier persists the base ID and thinking separately; the adapter encodes the selector when writing OpenCode files.
- Provider ownership is derived from the model ID's first segment, not from `config.provider`.

**Layering and seams**
- Pure decisions live in `thinking.ts` and `opencode-models.ts`; I/O stays in the adapter (filesystem), prompt service (inquirer), and init (console).
- The untrusted-input seam is unchanged: `opencode.json` and `~/.atelier/config.json` are parsed where they are today and validated by `OpenCodeConfigSchema` (provider enum plus per-model thinking check).
- Test seams: the `HarnessAdapter` interface (assert installed files/JSON and removal), the pure functions in `thinking.ts`/`opencode-models.ts`, and scripted prompt tests.

**Module growth**

| Module | Change | What it gains |
|--------|--------|---------------|
| `src/types.ts` | modify | `claude-agent` provider member |
| `src/utils/schemas.ts` | modify | `claude-agent` in `OPENCODE_PROVIDERS` |
| `src/utils/thinking.ts` | modify | Claude Agent option branch |
| `src/utils/opencode-models.ts` | new | model/provider/selector interpretation |
| `src/adapters/opencode.ts` | modify | Claude Agent catalog/defaults, combined picker catalog, selector writing, model-driven region/warming; no new state, predicates extracted to keep growth small |
| `src/services/prompt.ts` | modify | guard allowlist; warming keyed to session model |
| `src/commands/init.ts` | modify | hints keyed to used providers |
| `README.md` | modify | provider row, mixing behavior, prerequisite |

## API Design

**Module contracts**

```ts
openCodeModelProvider(model: string): string
// Text before the first "/", or the whole string when there is no "/".
// "claude-agent/opus" -> "claude-agent"; "openrouter/anthropic/claude-opus-5.5" -> "openrouter"

openCodeModels(config: { default_model: string; agents?: readonly { model: string }[] }): string[]
// [default_model, ...agents.map(a => a.model)]

openCodeUsesProvider(config: { default_model: string; agents?: readonly { model: string }[] }, provider: string): boolean
// Any model in openCodeModels() has openCodeModelProvider(model) === provider

openCodeModelSelector(model: string, thinking?: Thinking): string
// claude-agent/* with thinking defined and !== "default" -> `${model}#${thinking}`
// otherwise -> model (base ID unchanged; other providers carry effort via options)
```

`openCodeThinkingOptions(model, thinking)` is unchanged for all current providers; for `claude-agent/*` it asserts the thinking level is supported and returns `{}`.

**Adapter outputs (`src/adapters/opencode.ts`)**
- `modelsForProvider('claude-agent')` returns `claude-agent/haiku`, `claude-agent/sonnet`, `claude-agent/opus`, `claude-agent/fable`, `claude-agent/best`.
- `defaultSection('claude-agent')` returns session `claude-agent/opus`, sentinel `claude-agent/haiku`, oracle `claude-agent/opus`, architect `claude-agent/sonnet`, keymaker `claude-agent/sonnet`, with thinking `medium, low, xhigh, high, default` and plan `high`.
- `promptSection` passes the combined catalog (all providers in `OPENCODE_PROVIDERS` order) to `promptForOpenCodeModels`; `provider` still seeds defaults and is persisted.
- Agent files write `model: "<selector>"` in frontmatter using `openCodeModelSelector(agent.model, agent.thinking)`; thinking options come from `openCodeThinkingOptions`.
- `opencode.json`:
  - top-level `model`: `config.default_model` (base ID, no variant)
  - `agent.build.model` / `agent.plan.model`: selector with each slot's thinking
  - `provider.amazon-bedrock.options.region = 'us-east-1'` written as `us-east-1` iff `openCodeUsesProvider(config, 'amazon-bedrock')` and `opencode.json` sets no region; an existing region is kept
  - `providers.openrouter.settings.cache.warming = true` written iff the session provider is `openrouter` and `warming === true`; the existing legacy `provider.openrouter` skip still applies
- Removal (`stripOpenCodeConfig`): top-level `model` cleared only while it equals `config.default_model`; Atelier `agent.build`/`agent.plan` entries stripped while user keys remain; Bedrock `region` removal deletes only the exact Atelier-owned `us-east-1` value and preserves custom regions; warming cleared under the existing exact-`true` rule.
- Errors unchanged: invalid thinking raises `InvalidConfigError`; malformed `opencode.json` raises `HarnessConfigError`; write failures raise `FileWriteError`.

**Prompt and CLI**
- `guardProvider` accepts `claude-agent`.
- The warming question is asked after the session model is chosen, iff `openCodeModelProvider(result.default_model) === 'openrouter'`; `result.warming` is set from the answer. Non-OpenRouter sessions leave warming to be cleared on merge as today.
- `init` hints: any selected `openai/*` model prints the existing `opencode auth login --provider openai` hint; any selected `claude-agent/*` model prints `claude auth login  # required before Claude Agent works` and `opencode auth login claude-agent  # connect your Claude account`.

## Data Model

No schema shape changes or migrations are needed.

- **`~/.atelier/config.json`**: `opencode.provider` enum gains `claude-agent`; models remain free strings; existing configs stay valid.
- **`opencode.json`**: shape unchanged; selectors gain optional `#variant` (OpenCode-native syntax); unrelated user keys stay untouched.
- **Agent Markdown**: shape unchanged; Claude Agent models include `#variant` in `model`.
- No database or persistent-state changes.

## Trade-offs

- **Chosen approach:** provider seeds defaults, pickers span all catalogs. Rejected per-slot provider prompts (double the prompts, rewrite the prompt flow, complicate `provider` semantics and migration) and a shared cross-harness provider descriptor (speculative; other harnesses use different config formats and have no mixing requirement). A per-slot provider prompt can be added later if cross-provider search proves awkward.
- **Why it wins:** keeps the existing flow, config shape, and removal guarantees; model IDs are already provider-prefixed, so one searchable picker delivers mixing without new UI; provider-specific behavior derives from the selected models, so mixed configs behave consistently.
- **Known limitations:**
  - Switching the seed provider resets all slot picks to that provider's defaults (existing behavior).
  - The provider prompt is now a default seed while `provider` is persisted as chosen; it may not match every selected model.
  - Claude Agent depends on a local signed-in Claude Code installation; Atelier neither installs nor upgrades it, and remote workspaces are unsupported for this provider.
  - Claude Agent aliases are a static catalog mirroring the Claude harness; saved models outside the catalog remain selectable.
  - Session `max` thinking is allowed under OpenCode's existing Claude rules; whether Claude Code accepts `#max` in every mode is untested here.
  - Warming remains root-session-only and is offered only when the session model is OpenRouter.
  - Other harnesses remain single-provider.

## Open Questions

None blocking. The provider prompt wording stays unchanged unless it proves confusing.
