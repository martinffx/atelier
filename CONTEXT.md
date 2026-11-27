# Atelier Context

The domain language for Atelier's development workflow and CLI, which installs agent definitions and harness-native configuration into AI-harness directories.

## Language

**Harness**

The installed AI client environment that Atelier configures. Each harness has one adapter in the registry.

Examples: `claude`, `opencode`, `codex`

_Avoid_: IDE, editor, plugin host, platform

**Provider**

The model-hosting service or cloud provider that supplies the models used by a harness. Providers are independent of harnesses.

Examples: `anthropic`, `openai`, `amazon-bedrock`, `vertexai`, `opencode-zen`, `opencode-go`

_Avoid_: backend, vendor, model family

**Model**

A specific model identifier exposed by a provider and selected for a harness or agent.

Examples: `opus`, `gpt-5.6-sol`, `opencode/kimi-k2.6`

_Avoid_: engine, instance

**Session Model**

The one model a harness runs its main session on, stored as `default_model` in the harness section of `AtelierConfig`. Plan mode does not swap it. OpenCode's older `build_model` and `plan_model` are migrated into it.

_Avoid_: build model, plan model, default agent model

**Session Thinking**

The thinking level for the Session Model, stored as `build_thinking`. Claude has this one level only; Codex and OpenCode also have Plan Thinking. Per-agent levels are separate, in `agents[].thinking`.

_Avoid_: build mode thinking, main effort

**Plan Thinking**

A separate thinking level for plan mode on the same Session Model, stored as `plan_thinking` (Codex and OpenCode only). It is not a plan model: it never selects a different model.

_Avoid_: plan model, plan effort setting, plan mode model

**Adapter**

A harness-specific module that installs and removes Atelier-managed artifacts for one harness. It translates agnostic agent templates into harness-native agent files and merges Atelier-managed settings into the harness's native configuration file. Adapters perform their own file I/O.

_Avoid_: generator, driver, backend

**God module**

A module with too many responsibilities, whose growth must be justified like a new abstraction and is forbidden past a hard size limit. Size is its measurable symptom; too many responsibilities is the problem.

_Avoid_: debt module, hub, grandfathered module

**Registry**

The static, compile-time collection of adapters keyed by harness name.

_Avoid_: factory, dispatcher, locator

**Skill**

A specialized knowledge module installed by the separate `npx skills` toolchain into `~/.agents/skills`. The Atelier CLI does not install or generate skill files.

_Avoid_: plugin, capability, prompt

**Inline Plan**

A concise implementation plan reviewed in conversation for bounded, well-understood work. It records context, scope, changes, files, and validation without creating a persisted spec, structured plan, tracked tasks, or a separate execution workflow.

_Avoid_: mini spec, informal spec, quick spec

**Spec-backed Plan**

A persisted implementation plan for substantial work that benefits from durable design decisions, dependency ordering, or coordination. It is derived from an approved `design.md` and recorded in `plan.json` with structured tasks.

_Avoid_: full plan, formal plan, big plan

**Built-in**

A skill, tool, or integration that a harness ships itself, rather than one installed by Atelier or the user. Each harness has its own Built-ins; there is no list shared across harnesses.

_Avoid_: bundled skill, native feature, default

**Conflicting Built-in**

A Built-in that clashes with an Atelier skill, or cannot work once the harness's bundled skills are disabled. Atelier always disables it.

**Optional Built-in**

A Built-in that works on its own and that the user may choose to disable. Atelier leaves it enabled by default.

**Agent Template**

An agnostic persona definition stored in `agents/{name}.md` inside the Atelier package. It is the source material that adapters translate.

_Avoid_: template file, source agent

**Agent / Subagent**

A harness-specific persona definition generated from a single Agent Template. The CLI uses a static list of agent templates and produces one harness-native agent file per template.

_Avoid_: persona, role, assistant

**Agent Selection**

The main agent explicitly selects the agent for each delegated step by matching the work to the agents' descriptions (see Delegation in `atelier-orchestrator`). Skills describe the kind of work and do not name agents.

_Avoid_: routing, dispatch table, agent assignment

**Debate**

The code-review phase in which an Author defends the change against the Critics' findings, Critics answer once, and a Judge rules on what stays contested. One round only. Turns are the **Defense** (Author), **Rebuttal** (Critic) and **Ruling** (Judge).

_Avoid_: challenge, second opinion

**Critic**

A prompt persona (Security, Correctness, Simplicity, Architecture, and others) that raises findings during Critique and answers the Author in Rebuttal. Not an agent type.

_Avoid_: reviewer (for the role; "review" means the whole run)

**Scout**

A prompt persona and code-review step after Triage. It locates code for the Critics and Author and runs the check hints once, producing the **Context Pack**. Read-only; not an agent type.

_Avoid_: recon

**Context Pack**

The Scout's output: `file:line` pointers plus recorded check results, shared by the Critics and the Author. It locates code and is never `code` evidence; its recorded checks may back `test` evidence. Each turn reads every line it quotes.

_Avoid_: context bundle

**Author** / **Judge**

Prompt personas in a Debate. The Author tests each finding against the code and defends the change; the Judge is impartial and rules on contested items shown as anonymous positions. Neither is an agent type.

_Avoid_: defender, prosecutor, moderator

**Finding Kind**

A finding's classification: issue, suggestion, question, nitpick or praise, combined with **blocking** (the change should not merge until it is resolved). The kind decides how far a finding goes in the Debate. Severity applies to issues only.

_Avoid_: priority, category

**Resolver**

A prompt persona in spec-loop that grills a contradiction or an rs question against `design.md`, `plan.json` and the code, and returns the recommended answer and whether it is within bounds. It answers in the human's place during an unattended run. Not an agent type.

_Avoid_: arbiter, decider

**Unattended Decision**

A Resolver's in-bounds answer that spec-loop adopts without asking the human and records in the spec's `decisions.md`. An answer is out of bounds, and stops the run, when it would change the design's goal or an agreed contract, weaken acceptance criteria or tests, need something the run was not authorized to do, or settle an rs question that requires user approval.

_Avoid_: auto-decision, assumption

**Correction**

A human redirect that the agent could have avoided using information it already had, or an error that escaped: a blocking review finding, commit-level validation or CI failing twice, or a fix commit after the PR opened. Agent self-correction within a step, answers to design questions, plan review notes, new scope and expected first failures in TDD are not Corrections. One incident counts once, however many places show it.

_Avoid_: mistake, rework, feedback

**Nudge**

A small change to the environment that makes the desired behaviour the default, so the Correction is less likely to be needed again. A deterministic check is preferred over prose, and prose over `AGENTS.md`. A Nudge may delete or repair existing text.

_Avoid_: rule, guardrail, lesson

**AtelierConfig**

The CLI's own persisted JSON configuration. It records the package version, skills source, skills path, and a per-harness section containing provider choice, model selections, and agent list.

_Avoid_: settings, profile, manifest

**HarnessConfig**

A harness's native configuration file (e.g. `opencode.json`, `.claude/settings.json`, `.codex/config.toml`). The adapter merges Atelier-managed keys into this file without overwriting unrelated user settings.

_Avoid_: client config, IDE config

## Resolutions

- **Provider** was previously overloaded to mean both the model family for simple harnesses and the OpenCode provider selection. Provider is now always the model-hosting service. It is persisted explicitly in `OpenCodeConfig` and optionally in `SimpleConfig` with harness defaults (`anthropic` for Claude, `openai` for Codex).
- **Harness** was previously conflated with provider. Harness is strictly the target AI client.
- **Skill installation** was previously listed as an adapter responsibility. Skills are installed by the `npx skills` toolchain; the Atelier CLI does not generate skill-related files.
- **Agent discovery** was previously proposed as dynamic scanning of `agents/*.md`. The CLI uses a static list of agent templates; dynamic scanning is not needed for this refactor.
- **AtelierConfig vs HarnessConfig** is now explicit: `AtelierConfig` is the CLI's persisted state; `HarnessConfig` is the harness's native file, written only by the adapter.
- **fileList and remove** use the same canonical list of Atelier-managed files. `fileList` reports existence; `remove` deletes those files.
- **Agent Selection** was previously hard-coded per workflow step (`/code-review` named `oracle` for every reviewer persona). Selection is now explicit and made by the main agent from the kind of work, per `atelier-orchestrator`; skills never name an agent, so descriptions are the routing surface.
- **spec-loop contradictions** previously stopped the run for the human, and `code-review rs` was banned from the loop. spec-loop now resolves them as Unattended Decisions and runs rs with the Resolver answering, repeating rq and rs until no blocking finding remains.
- **Agent Template** set is `sentinel` (read-only recon), `oracle` (critical analysis), `architect` (technical design) and `keymaker` (implementer of settled designs, the only template installed with write access in Codex).

## Example dialogue

> **Dev:** We want to support Codex through Amazon Bedrock.
>
> **Maintainer:** That means the harness is `codex`, the provider is `amazon-bedrock`, and the models are the Bedrock-hosted GPT identifiers. The Codex adapter will translate the same agent templates into `.codex/agents/*.toml` files using the Bedrock model names.
>
> **Dev:** Where does the provider get recorded?
>
> **Maintainer:** In the `codex` section of `.atelier/config.json` as an optional `provider` field that defaults to `openai`. The `.codex/config.toml` file only contains harness-native settings; the adapter merges them without touching user edits.

## Known limitations

- **Non-atomic init/remove**: `init` writes harness-native files before writing `.atelier/config.json`; `remove` deletes harness files before updating `.atelier/config.json`. A crash between these steps can leave config and files inconsistent. This is accepted for a personal dev CLI; if it causes real problems, wrap config writes in temp-file + rename and update config before deleting files.
