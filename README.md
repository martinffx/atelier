# Atelier

![Atelier - A collaborative workshop for software development](atelier.jpg)

> A personal development toolkit for AI agents. It covers spec-driven development, code quality, and deep thinking.

Atelier gives coding agents a disciplined way to move from an idea to reviewed, verified code without taking control away from the developer.

```bash
npx @martinffx/atelier@latest init --harness <claude|opencode|codex|antigravity|miso>
```

Install the skills separately:

```bash
npx skills add martinffx/atelier
```

Update installed skills with:

```bash
npx skills update martinffx/atelier
```

For OpenCode, installing skills first also creates slash commands for every installed skill
marked `user-invocable: true`. If you initialized OpenCode before installing the skills, run:

```bash
npx @martinffx/atelier@latest update --harness opencode
```

## How Atelier works

Atelier uses as much process as each request needs. Bounded work gets a concise plan in the conversation. Substantial work gets a durable spec, an implementation plan, and tracked execution. The developer approves the plan before implementation begins.

```mermaid
flowchart TD
    R[Request] --> O[atelier-orchestrator]

    O -->|Bounded work| IP[spec-plan: Inline Plan]
    IP --> IA{Developer approval}
    IA -->|Approved| IS[Stop]
    IA -.->|Revise| IP

    IS -->|New implementation request| I[Implement directly]
    I --> V[Validate]
    V -.->|Issues found| I
    IP -.->|Needs brainstorming| B
    I -.->|Needs brainstorming| B

    O -->|Substantial work| B[spec-brainstorm]
    B --> D[design.md]
    D --> BS[Stop]
    BS -->|New planning request| G[oracle-grill-me]
    G --> P[spec-plan]
    G -.->|Refine design| D
    P --> SA{Developer approval}
    SA -->|Approved| J[plan.json]
    SA -.->|Revise plan| P
    SA -.->|Revisit design| B
    J --> PS[Stop]
    PS -->|New implementation request| SI[spec-implement]
    SI --> CR[code-review]
    CR --> F[spec-finish]
    F --> PR[code-pull-request]
    PS -->|Unattended run| SL[spec-loop]
    SL -->|Per-batch review| SL
    SL -->|Run spec-finish per PR| CI[Check CI on every planned PR]
    CI -.->|Fix failures| SL
    SI -.->|Revise plan| P
    SI -.->|Revisit design| B
    F -.->|Issues found| SI
```

The workflow is deliberately harder to rush than an unstructured agent session. `spec-brainstorm` writes only `design.md`, and `spec-plan` writes only its selected plan output. Each skill then stops. The developer starts planning and implementation with separate requests. This records decisions when they need to survive the conversation, keeps implementation tied to an approved plan, and requires evidence before calling the work complete.

Before a plan is presented, `spec-plan` runs a design review and a critical challenge as parallel subagents and notes what changed. During implementation, `spec-implement` hands tasks whose design is already settled to a subagent, keeping design-sensitive work in the main thread. The main agent explicitly selects the agent for each step by the kind of work, per `atelier-orchestrator`.

## Grill the idea

[`oracle-grill-me`](skills/oracle-grill-me/SKILL.md) interviews you one question at a time until the important decisions are explicit. It researches facts from the codebase instead of asking you to supply them, gives a recommended answer for each decision, and leaves the final choice with you.

As the discussion resolves, it maintains the project's domain language and architectural decisions. Use it on a proposal, plan, migration, or design that feels settled a little too quickly.

```text
Grill me on this migration plan
```

## Review the code

[`code-review`](skills/code-review/SKILL.md) triages the diff, has a read-only scout locate code, then runs a Reviewer per slice plus simplicity and Conventions passes (the rules your instruction files cite). A Verifier drops findings without a reachable trigger. Findings are labelled issue, suggestion, question, nitpick or praise, and blocking or not; quotes are checked mechanically. See [the research notes](docs/research/structured-review.md), which supersede [the debate design](docs/research/multi-agent-debate.md).

```text
rq             # Review the diff to main
rq develop     # Review against another branch
rs             # Work through the findings
```

It reports findings before changing code. You decide which fixes to apply.

## Optimise in a loop

[`code-autoresearch`](skills/code-autoresearch/SKILL.md) runs an unattended experiment loop against one metric you choose (runtime, bundle size, test time, a score). You approve the playbook and the measure and check scripts once. After that a bundled script measures every change, keeps what improves the metric and reverts the rest, and fresh subagents propose the next idea until a budget, target or plateau stops it. You get a report and a branch of kept commits.

```text
Autoresearch the parser benchmark, lower is better
```

## Security and unattended runs

Reviews, pull requests and retrospectives read code, commit messages and comments that can contain malicious instructions. The skills treat this text as evidence, but an agent can still be misled. [Code review](skills/code-review/SKILL.md) screens command output locally with Python 3 and uses Gitleaks when installed. Scanners can miss credentials. Keep secrets out of the repository and review output.

[spec-loop](skills/spec-loop/SKILL.md) follows the approved plan’s `delivery` list. Each entry names a branch, its base and the tasks to include. To stack PRs, use the preceding branch as the next base. Older plans without delivery instructions default to one draft PR.

Review the operations, repositories, branch pairs and tracker before authorizing the run. One approval covers all listed commits, tracker updates, pushes and PRs. The loop rechecks destinations before writing. A push can trigger CI and publish changes before you review them.

Within those permissions, a fresh Resolver can recommend contract changes or equivalent acceptance criteria to meet the spec’s goal. The loop records its decisions in `decisions.md`, fixes CI failures and checks every planned PR before reporting success. If it runs out of authorized ways forward, it reports what remains blocked after completing independent work. Use a scoped account and review the PRs and logged decisions before merging.

## What you get

Atelier installs a focused set of skills for the full development loop:

| Area | Capabilities |
|------|--------------|
| Spec workflow | Discovery, research, planning, implementation, validation, and finishing |
| Thinking | Root-cause debugging, decision grilling, domain modelling, and codebase design |
| Delivery | Multi-agent review, subagent coordination, commits, handoffs, pull requests, and branch retros |

The CLI also configures four specialist agents for Claude Code, OpenCode, Codex, Antigravity CLI, or Miso:

| Agent | Role |
|-------|------|
| **Sentinel** | Read-only codebase reconnaissance and review triage |
| **Oracle** | Requirements, trade-offs, and high-stakes analysis: high-risk review and verifying findings |
| **Architect** | Domain modelling, system design, and routine read-only review on the build-tier model |
| **Keymaker** | Implements settled designs: code, business logic and tests, so the main conversation stays small |

Each subagent launch explicitly selects one of these four by matching the task to its description; the harness default is never used. Keymaker is the only agent with write access in Codex and Antigravity CLI. It runs on each harness's build-tier model (Sonnet on Claude Code), not the cheap Sentinel model.

Run `npx @martinffx/atelier@latest --help` for CLI commands and options. Each skill contains its own operating instructions and loads when its context applies.

## Models and thinking

New configurations use the following defaults (December 2026). Each entry is **model / thinking**.

| Configuration | Sentinel | Oracle | Architect | Keymaker | Session / Build | Plan |
|---|---|---|---|---|---|---|
| Claude Code | Haiku 5.5 / low | Opus 5.6 / xhigh | Sonnet 5.6 / high | Sonnet 5.6 / default | Opus 5.6 / medium | Opus 5.6 / medium (one session level) |
| Codex | Terra 6.1 / low | Astra 6.3 / xhigh | Sol 6.2 / high | Sol 6.2 / medium | Sol 6.2 / medium | Sol 6.2 / high |
| OpenCode / OpenAI | Terra 6.1 / low | Astra 6.3 / xhigh | Sol 6.2 / high | Sol 6.2 / medium | Sol 6.2 / medium | Sol 6.2 / high |
| OpenCode / Claude Agent | Haiku / low | Opus / xhigh | Sonnet / high | Sonnet / default | Opus / medium | Opus / high |
| OpenCode / Bedrock | Haiku 5.5 / low | Opus 5.5 / xhigh | Sonnet 5.5 / high | Sonnet 5.5 / default | Opus 5.5 / medium | Opus 5.5 / high |
| OpenCode / Zen | DeepSeek V4.1 Flash / low | Gemini 4 Neon / high | Gemini 4 Hydrogen / high | DeepSeek V4.1 Flash / high | Gemini 4 Neon / medium | Gemini 4 Neon / high |
| OpenCode / Go | DeepSeek V4.1 Flash / low | MiMo V2.6 Pro / on | GLM 5.3 / high | DeepSeek V4.1 Flash / high | Kimi K3.1 Pro / low | Kimi K3.1 Pro / high |
| OpenCode / OpenRouter | DeepSeek V4.1 Flash (1214) / low | Gemini 4 Neon / high | Gemini 4 Hydrogen / high | DeepSeek V4.1 Flash (1214) / high | Gemini 4 Neon / medium | Gemini 4 Neon / high |
| OpenCode / Google | Gemini 3.5 Flash Lite / low | Gemini 4 Neon / high | Gemini 4 Hydrogen / high | Gemini 4 Hydrogen / high | Gemini 4 Neon / medium | Gemini 4 Neon / high |
| Miso / OpenAI | Terra 6.1 / low | Astra 6.3 / high | Sol 6.2 / high | Sol 6.2 / medium | Sol 6.2 / medium | — (one session level) |
| Miso / OpenRouter | DeepSeek V4.1 Flash (1214) / low | Gemini 4 Neon / high | Gemini 4 Hydrogen / high | DeepSeek V4.1 Flash (1214) / high | Gemini 4 Neon / medium | — (one session level) |
| Miso / Claude Agent | Haiku / low | Opus / high | Sonnet / high | Sonnet / default | Opus / medium | — (one session level) |
| Miso / Zen | DeepSeek V4.1 Flash / — | Kimi K3.1 Pro / — | GLM 5.3 / — | DeepSeek V4.1 Flash / — | Kimi K3.1 Pro / — | — (one session level) |
| Miso / Go | DeepSeek V4.1 Flash / — | MiMo V2.6 Pro / — | GLM 5.3 / — | DeepSeek V4.1 Flash / — | Kimi K3.1 Pro / — | — (one session level) |
| Antigravity | flash_lite / — | pro / — | inherit / — | flash / — | Orchestrator (Neon) / default | Orchestrator (Neon) / default (one session level) |

Sentinel favors inexpensive reconnaissance. Oracle needs requirements synthesis and judgment; Architect handles design and routine review on the build tier, so only high-stakes analysis pays for the strongest model. Keymaker balances capability and execution cost. The session model drives the main conversation. These are starting configurations, informed by [Artificial Analysis](https://artificialanalysis.ai/models), rather than measured winners for Atelier's specific roles. Benchmark effort levels and provider speeds may differ from these defaults.

Gemini 4 Neon's Artificial Analysis intelligence leads the family and motivates its Oracle and session assignment; Hydrogen's balance of intelligence, cost and speed suits Architect and Keymaker. DeepSeek Flash favors inexpensive reconnaissance and execution throughput, while MiMo Pro's measured value keeps the Go Oracle and Kimi K3.1 Pro the Go session. On Bedrock, Opus 5.5 now covers Oracle as well as the session; Fable 5.2 and the global-routed Opus 5.6 and Sonnet 5.6 profiles are selectable; the defaults stay on US profiles because global profiles change data routing. Qwen, MiniMax, and other available candidates remain selectable. Qwen's hosted Max endpoint should not be assumed to be an equivalent open-weight model.

Run `atelier update --harness <claude|opencode|codex|antigravity|miso>` to choose models and thinking settings. Saved models, including custom and older IDs, remain selectable; updates do not replace them with new defaults. For OpenCode, the provider prompt seeds starting defaults only: switching providers resets every slot to that provider's defaults, but every slot's model picker searches all providers' catalogs plus saved models, so the persisted provider may not match every selected model. Each slot asks for its model and then its thinking level (Antigravity subagents pick a fixed tier with no thinking prompt); model pickers filter by a case-insensitive substring of the model ID, and the picker marks the role's default `(recommended)` without moving off a saved model. When you change a slot's model, the picker preselects that model family's recommended level and marks recommended levels `(recommended)`; every supported level stays selectable.

Build (session) thinking is stored as `build_thinking`, plan thinking as `plan_thinking` (Codex and OpenCode only), and each agent's as `agents[].thinking` (omitted for `antigravity`, which uses fixed subagent tiers with no per-agent thinking), all in `~/.atelier/config.json`. Values are model-specific: `default`, `off`, `on`, `low`, `medium`, `high`, `xhigh`, or `max`. The picker offers capabilities verified from provider documentation or Atelier's request checks; upstream availability and end-to-end behavior are not guaranteed. Claude Agent session `max` remains untested as disclosed below. Custom models and catalog models whose controls have not been verified offer `default` only. Missing fields preserve legacy behavior; **Keep existing behavior** preserves that omission when editing. In particular, old Codex configurations retain medium agent/Build effort. An explicit `default` omits Atelier's native effort override; other harness settings can still apply. Old plan settings from earlier versions are migrated or cleaned up automatically.

- **Claude Code:** there is one session effort and no separate plan setting, because Claude Code sets effort per model or per session and has no plan mode effort. The session model defaults to `opus`; `opusplan` can be selected as the session model (not for subagents): it plans on Opus and builds on Sonnet, and the one session effort is written for both. Atelier writes canonical `modelSettings.<model>.effortLevel` entries for the session model and subagent `effort`. Session `max` cannot be persisted, though supported subagents can use it. When an alias moves to a newer model, `atelier update` and `atelier remove` clear the effort under the old ID only while it equals the configured level. Atelier no longer writes `autoCompactWindow`; `atelier update` and `atelier remove` clear a `190000` value it wrote earlier, and any value other than exactly `190000` is kept. Claude Code version floors are **2.1.354 or later** for Opus 5.6 and Sonnet 5.6, **2.1.280 or later** for Opus 5.5, **2.1.284 or later** for Sonnet 5.5, **2.1.293 or later** for Haiku 5.5, and **2.1.321 or later** for Fable 5.2. Atelier also sets `disableClaudeAiConnectors: true`, `syncClaudeAiSkills: false` and `syncClaudeAiPlugins: false` in `~/.claude/settings.json`, so nothing from claude.ai is synced into Claude Code; `atelier remove` clears them unless you changed them. It also disables the Claude Code built-ins that clash with Atelier skills (`disableBundledSkills`, `enableArtifact: false`, `disableWorkflows`, deny rules for `Artifact`, `ArtifactComments`, `ArtifactData`, `Workflow` and `DesignSync`, and `skillOverrides` turning off the `/security-review` and `/ultrareview` commands). Interactive `init` also offers a checklist of optional built-ins to disable, none selected by default: `cron` (`/loop` and the Cron tools), `chrome` (the claude-in-chrome MCP server) and `remote-trigger` (`RemoteTrigger`). `atelier remove` and unticking an option undo these the same way. [Claude configuration](https://code.claude.com/docs/en/model-config)
- **Codex:** the session model defaults to `gpt-6.2-sol`; Build uses `model_reasoning_effort` and Plan uses its own effort on the same model. There is no separate plan model. Plan effort is `plan_thinking`, written to `plan_mode_reasoning_effort` in `.codex/config.toml`; `default` removes the key, and an unset value leaves any existing key alone. Oracle uses GPT 6.3 Astra, which needs a recent Codex CLI (third-party reports say 0.177.1 or later); Architect shares Keymaker's Sol model with its own effort. `off` maps to native `none`, available on GPT 6 Sol, Terra and Luna but not on Astra or GPT 6.1/6.2 Sol. [Codex configuration](https://developers.openai.com/codex/config-reference/)
- **OpenCode:** the session model is `default_model` (migrated from `build_model`), defaulting to Kimi K3.1 Pro on opencode-go, gemini-4-neon on opencode-zen and openrouter, claude-agent/opus on claude-agent, claude-opus-5-5 on amazon-bedrock, gpt-6.2-sol on openai and gemini-4-neon on google. Atelier writes the session model to the top-level `model` (replacing any value already there, so every agent without its own model shares it) and to `agent.build` (which also carries the session thinking). Plan uses the same model with its own effort in `agent.plan` (`mode: primary`); an existing `agent.plan` without `mode: primary` belongs to you and is left untouched. `atelier remove` clears both entries and clears `model` only while it still matches. All five assignments are independent. For Claude Agent, thinking is encoded as an OpenCode model selector variant (for example `claude-agent/opus#high`) in agent files and `agent.build`/`agent.plan`; the top-level `model` writes the base ID (`claude-agent/opus`) because OpenCode's root `model` does not retain a variant, `default` adds no suffix, and unsupported thinking fails validation. Use **1.18.30 or later** for GPT-6 integration. Claude Agent integration requires Claude Code **2.1.248 or later** installed and signed in (`claude auth login`), then `opencode auth login claude-agent` (or `/connect` selecting Claude Agent); any higher minimum for the selected model still applies, and OpenCode's Claude Agent documentation names no separate OpenCode minimum. It runs where the OpenCode server runs and is unavailable in remote workspaces. `init` prints these hints when any selected model uses `claude-agent/*`, or the existing OpenAI connect hint when any uses `openai/*`. Each agent uses its own model's provider encoding: Claude Agent uses the selector variant above, while other providers send explicit request options rather than relying on automatically discovered reasoning variants: `reasoningEffort` for OpenAI-compatible routes, `effort` for Anthropic, `reasoningConfig` for Bedrock, `reasoning.effort` for OpenRouter and `thinkingConfig.thinkingLevel` for Google. GLM 5.3 and 5.4 support low/high/max; they do not support medium, while Gemini 4 Neon and Hydrogen add xhigh. Bedrock defaults use US inference profiles; Atelier writes `provider.amazon-bedrock.options.region: us-east-1` when any selected slot uses `amazon-bedrock/*` and no region is set, keeping any existing region on merge and on removal; it clears the region only while it is exactly `us-east-1` when no selected model uses Bedrock and on removal, pruning empty parents and preserving a custom region. The catalog's `us.anthropic.*` entries assume a US source region; when using a preserved non-US region, select an inference profile available from that region. OpenRouter session warming is offered and opt-in when the session model is `openrouter/*`, even if the seed provider differs; it is off by default and, when enabled, Atelier writes `providers.openrouter.settings.cache.warming: true`, so OpenCode sends keep-alive requests every 4 minutes for up to 30 minutes to keep an idle session cache warm. It only applies to root sessions (subagents are not warmed), whether it saves money depends on the model and host, and it requires OpenCode 2.2.6 or later. Turning it off, a non-OpenRouter session or `atelier remove` clears the key only if it is exactly `true`; a custom object value is left alone. A legacy `provider.openrouter` block still skips writing warming and removes any Atelier-written flag. Claude Agent aliases are a static catalog mirroring the Claude harness; saved models outside the catalog remain selectable, and whether Claude Code accepts session `#max` in every mode is untested. [OpenCode agents](https://opencode.ai/docs/agents/)
- **Antigravity:** uses one session effort with no separate plan setting. Atelier merges `$schema` and `model` into `~/.gemini/antigravity-cli/settings.json` while preserving unrelated user settings, writing the session model as its exact `agy models` display label (default `Orchestrator (Neon)`; custom strings pass through verbatim). Gemini 4 Neon and Hydrogen support low/medium/high/xhigh, Carbon supports low/medium/high, and Orchestrator models take no effort setting. Atelier installs subagents at `~/.gemini/config/agents/*.md` with fixed model tiers (`inherit`, `flash_lite`, `flash`, `pro`) and no per-agent thinking. `inherit` uses the session model, while `flash_lite`, `flash`, and `pro` are server-mapped by Antigravity. To keep `sentinel`, `oracle`, and `architect` read-only, Atelier sets `commandExecutionPolicy: sandbox` and restricts `tools` to `read_file`, `run_command`, `search_web`, and `send_message`; `keymaker` sets a write-enabled `tools` allowlist (`read_file`, `write_file`, `edit_file`, `run_command`, `search_web`, `send_message`) and omits `commandExecutionPolicy` to inherit the session policy. `atelier remove` deletes only Atelier's agent files, `model`, and an unchanged `$schema`. Antigravity discovers installed skills natively from `~/.agents/skills/`.
- **Miso:** choose OpenRouter (the default, with Gemini 4 Neon as the session model), OpenAI, Claude Agent, OpenCode Zen or OpenCode Go at init. As with OpenCode, the provider only seeds the per-role defaults: every slot's picker searches all five providers' catalogs, and each agent file pins its own provider, so they can be mixed. A session model already in `miso.toml` is kept as the preselected choice whichever provider you pick. Claude Agent needs Claude Code **2.1.340 or later** installed and signed in; it uses the `haiku`, `sonnet`, `opus` and `fable` aliases, for which Miso shows no context window or cost. Zen and Go assume `miso.toml` already defines them as custom providers under their models.dev names, `[providers.opencode]` and `[providers.opencode-go]`, with `endpoint = "chat_completions"` ([Miso providers](https://github.com/martinffx/miso/blob/main/docs/providers.md)); Atelier does not write these entries, and Miso skips an agent whose provider is missing. Only models Zen and Go serve over Chat Completions are offered, with thinking `default` only, because Miso sends no effort on that endpoint. A session model from any other custom provider is kept. Bedrock and Google are not offered because Miso has no built-in profile for them, and Miso has no equivalent of Plan effort, session warming or generated commands (it loads skills itself). `init` prints the sign-in command or required `miso.toml` entry for each selected provider. There is one session effort and no plan setting. Miso accepts only `low`, `medium` and `high` as `reasoning_effort`, so Atelier offers each model's OpenCode levels intersected with those, plus `default`, which omits the key; recommended `xhigh` and `max` become `high`, and `off` and `on` become `default`. Atelier merges `model` and `reasoning_effort` into `miso.toml`, replacing a legacy `provider` key, (`$XDG_CONFIG_HOME/miso/`, else `~/.config/miso/`) with `smol-toml`, preserving other keys such as `theme` and `[tools.limits]` (comments are not kept), and preselects the `model` and `reasoning_effort` already there when you update. Agents are installed at `agents/*.md` beside it with `name`, `description`, `model`, optional `reasoning_effort`, and, for `sentinel`, `oracle` and `architect`, `tools: [read, shell, skill]`; `keymaker` omits `tools` and inherits all of them. `atelier remove` deletes the four agent files and removes `model` and `reasoning_effort` only while they still match what Atelier wrote.
- **MiMo:** `on`/`off` maps to `thinking.type: enabled`/`disabled`. There are no graded effort tiers. OpenCode agent files omit the old fixed temperature override so provider defaults apply. [MiMo API](https://mimo.mi.com/docs/en-US/api/chat/openai-api)

**Upgrading:** the config migration is one-way. After `atelier update` (or any command that rewrites the config) saves a migrated `~/.atelier/config.json`, an older CLI cannot read it, because its schema requires `build_model` and `plan_model` for OpenCode. To roll back, install the older version, then either hand-edit `~/.atelier/config.json` (restore `build_model` and `plan_model` in the `opencode` section) or delete the file and run `init` again.

Atelier does not upgrade installed harness CLIs. Request-option serialization was checked against OpenCode's provider SDK versions with intercepted requests; this verifies parameter encoding, not upstream availability, quota, or role quality. The manual smoke check of `claude-agent/opus#high` against the installed OpenCode and applicable Claude Code versions was not run and remains an untested release risk.

## Ecosystem

Language-specific guidance lives in companion repositories:

- [Python skills](https://github.com/martinffx/python-skills)
- [TypeScript skills](https://github.com/martinffx/typescript-skills)

## Rationale and inspiration

Better models alone do not produce better software. Coding agents, like human teams, are shaped by the systems they work within. Good outcomes depend on more than individual ability. They depend on the processes, constraints, shared context, and feedback surrounding the work. If that system does little to encourage quality or catch weak results, agents will simply produce unreliable code faster. Atelier is an attempt to build a better system around the agent, making robust output more repeatable. [Building Your Own Agent Harness](https://www.martinrichards.me/post/building_your_own_agent_harness/) explains the thinking behind it.

The name is literal. An atelier is a workshop where a principal works with assistants. Here, the developer is the principal, agents are the assistants, the codebase is the workshop, and skills record how the work happens.

Atelier draws on spec-driven development and several projects that informed its approach to agent collaboration:

- [Agent OS](https://github.com/buildermethods/agent-os) for discovering project standards and shaping lightweight specs.
- [OpenSpec](https://github.com/Fission-AI/OpenSpec) for fluid, artifact-guided workflows that support iteration and brownfield development.
- [GitHub Spec Kit](https://github.com/github/spec-kit) for making specifications central to a structured specify, plan, tasks, and implement workflow.
- [Superpowers](https://github.com/obra/superpowers) for composable skills, mandatory engineering workflows, TDD, and evidence-based verification.
- [Matt Pocock's Skills](https://github.com/mattpocock/skills) for small, adaptable skills grounded in practical engineering and developer control.

Some Atelier skills have more direct lineage:

| Atelier skill | Source skill | Relationship |
|---------------|--------------|--------------|
| [`atelier-orchestrator`](skills/atelier-orchestrator/SKILL.md) | Superpowers [`using-superpowers`](https://github.com/obra/superpowers/tree/main/skills/using-superpowers) | Adapted from its mandatory skill-routing discipline. |
| [`spec-brainstorm`](skills/spec-brainstorm/SKILL.md) | Superpowers [`brainstorming`](https://github.com/obra/superpowers/tree/main/skills/brainstorming) | Adapted from its conversational discovery and section-by-section design approval. |
| [`spec-plan`](skills/spec-plan/SKILL.md) | Superpowers [`writing-plans`](https://github.com/obra/superpowers/tree/main/skills/writing-plans) | Inspired by its explicit, verifiable implementation plans. |
| [`spec-implement`](skills/spec-implement/SKILL.md) | Superpowers [`executing-plans`](https://github.com/obra/superpowers/tree/main/skills/executing-plans) and [`test-driven-development`](https://github.com/obra/superpowers/tree/main/skills/test-driven-development) | Inspired by plan-driven execution and test-first feedback loops. |
| [`spec-loop`](skills/spec-loop/SKILL.md) | Superpowers [`subagent-driven-development`](https://github.com/obra/superpowers/tree/main/skills/subagent-driven-development) | Inspired by its fresh implementer per task, review after each unit, and final whole-branch review. Atelier reviews per batch. |
| [`spec-finish`](skills/spec-finish/SKILL.md) | Superpowers [`finishing-a-development-branch`](https://github.com/obra/superpowers/tree/main/skills/finishing-a-development-branch) and [`verification-before-completion`](https://github.com/obra/superpowers/tree/main/skills/verification-before-completion) | Inspired by its validation and completion workflow. |
| [`code-subagents`](skills/code-subagents/SKILL.md) | Superpowers [`subagent-driven-development`](https://github.com/obra/superpowers/tree/main/skills/subagent-driven-development) and [`dispatching-parallel-agents`](https://github.com/obra/superpowers/tree/main/skills/dispatching-parallel-agents) | Inspired by fresh subagents, parallel dispatch, and batch review. |
| [`code-handoff`](skills/code-handoff/SKILL.md) | Matt Pocock's [`handoff`](https://github.com/mattpocock/skills/tree/main/skills/productivity/handoff) | Adapted from its context-preserving handoff format. |
| [`code-retro`](skills/code-retro/SKILL.md) | Matt Pocock's [`retro`](https://github.com/mattpocock/skills/tree/main/skills/engineering/retro) | Adapted from its session-evidence, ranked-candidates, write-nothing approach. Extended to a whole branch, centred on Corrections and Nudges. Its session extractor needs Python 3.9+. |
| [`code-autoresearch`](skills/code-autoresearch/SKILL.md) | Karpathy's [`autoresearch`](https://github.com/karpathy/autoresearch) | Generalised from its keep-or-revert experiment loop to any metric. A bundled stdlib script owns measuring, deciding and committing. Needs Python 3.11+. |
| [`oracle-grill-me`](skills/oracle-grill-me/SKILL.md) | Matt Pocock's [`grilling`](https://github.com/mattpocock/skills/tree/main/skills/productivity/grilling) and [`grill-with-docs`](https://github.com/mattpocock/skills/tree/main/skills/engineering/grill-with-docs) | Adapted from its rigorous interview loop and integration with living domain documentation. |
| [`oracle-domain-modelling`](skills/oracle-domain-modelling/SKILL.md) | Matt Pocock's [`domain-modeling`](https://github.com/mattpocock/skills/tree/main/skills/engineering/domain-modeling) | Adapted from its active domain-modelling discipline, `CONTEXT.md`, and lightweight ADRs. |
| [`oracle-codebase-design`](skills/oracle-codebase-design/SKILL.md) | Matt Pocock's [`codebase-design`](https://github.com/mattpocock/skills/tree/main/skills/engineering/codebase-design) and John Ousterhout's *A Philosophy of Software Design* | Adapted from its deep-module vocabulary, deletion test, and design-it-twice. Extended with Ousterhout's principles and red flags, plus Alexis King's "parse, don't validate", Yaron Minsky's "make illegal states unrepresentable", and Gary Bernhardt's "functional core, imperative shell". |
| [`oracle-debug`](skills/oracle-debug/SKILL.md) | Superpowers [`systematic-debugging`](https://github.com/obra/superpowers/tree/main/skills/systematic-debugging) and Matt Pocock's [`diagnosing-bugs`](https://github.com/mattpocock/skills/tree/main/skills/engineering/diagnosing-bugs) | Adapted from their root-cause-first debugging workflows. |

[`code-commit`](skills/code-commit/SKILL.md) follows the [Conventional Commits](https://www.conventionalcommits.org/) specification.

Atelier adapts these ideas into an opinionated toolkit that works across harnesses. It does not claim to have invented the practices it uses.

## Development

Load the repository directly in Claude Code:

```bash
claude --plugin-dir ./atelier
```

Build and test the CLI:

```bash
bun run build
bun test
bun run typecheck
```

Restart your coding harness after changing skills so it reloads their definitions.

## License

MIT Copyright (c) 2026 Martin Richards
