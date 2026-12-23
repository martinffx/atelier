# Atelier Context

The domain language for Atelier's development workflow and CLI, which installs agent definitions and harness-native configuration into AI-harness directories.

## Language

**Harness**

The installed AI client environment that Atelier configures. Each harness has one adapter in the registry.

Examples: `claude`, `opencode`, `codex`, `antigravity`, `miso`

_Avoid_: IDE, editor, plugin host, platform

**Provider**

The model-hosting service or cloud provider that supplies the models used by a harness. Providers are independent of harnesses.

Examples: `anthropic`, `claude-agent`, `openai`, `google`, `amazon-bedrock`, `vertexai`, `opencode-zen`, `opencode-go`

_Avoid_: backend, vendor, model family

**Model**

A specific model identifier exposed by a provider and selected for a harness or agent.

Examples: `opus`, `gpt-5.6-sol`, `opencode/kimi-k2.6`

_Avoid_: engine, instance

**Session Model**

The one model a harness runs its main session on, stored as `default_model` in the harness section of `AtelierConfig`. Plan mode does not swap it. OpenCode's older `build_model` and `plan_model` are migrated into it.

_Avoid_: build model, plan model, default agent model

**Session Thinking**

The thinking level for the Session Model, stored as `build_thinking`. Claude, Antigravity and Miso use this single session level (no Plan Thinking); Codex and OpenCode also have Plan Thinking. Per-agent levels are separate in `agents[].thinking`, except in Antigravity, whose tier-based subagents omit per-agent `thinking`.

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

The main agent explicitly selects the agent for each delegated step by matching the work and its stakes to the agents' descriptions (see Delegation in `atelier-orchestrator`). Skills describe the kind of work (recon, routine analysis, high-stakes analysis, implementation) and do not name agents. Agents differ only by model tier, access (read-only or write) and standing contract; anything more specific belongs in the skill's prompt.

_Avoid_: routing, dispatch table, agent assignment

**Slice**

A disjoint part of the diff (one file group; never split by hunk) that one Reviewer owns findings for. Below about 300 changed lines there is one Slice. A Slice is `code` or `prose`, carries Triage-chosen risk focus lines, and is `high_risk` only on fixed triggers (auth, money, migrations, concurrency, public API contracts). Ownership is of findings, not read access: Reviewers read the whole repository.

_Avoid_: chunk, shard, partition

**Reviewer**

A prompt persona that owns the findings for one Slice and runs its Reading Procedures. A problem found in another Slice is handed off, not raised. Every issue states a reachable trigger. Not an agent type.

_Avoid_: critic, persona (a Reviewer is defined by procedure, not viewpoint)

**Reading Procedure**

A short, fixed set of functional reading steps a Reviewer applies to every hunk. Code Slices: Trace, Callers, Baseline, Tests. Prose Slices: References, Baseline, Contradictions, Links. Each Reviewer reports `coverage`, the procedures applied per hunk.

_Avoid_: checklist, scenario list

**Conventions**

A whole-diff pass that checks skill and instruction compliance, test level (tests go through the public interface) and test-only production code, then secondary codebase patterns. It reports `rules_checked`. Every finding cites a rule line or at least two existing examples. Rule breaches are blocking; pattern-only findings are not. Simplicity owns only necessity and deletion with no rule behind it.

_Avoid_: style review, lint

**Convention Sources**

The instruction files, skills and routed reference files that implementers, plan review and the Conventions pass all follow: AGENTS.md / CLAUDE.md up the tree from touched paths, root CONTEXT.md and ADRs, user-level instruction files, and skills found by name, path or description, resolved to the reference files their routing tables match plus every anti-pattern list. One shared walk, run inline by the main agent; process skills (orchestrator, spec-*, commit/PR) are skipped. Handed over as "read these files", and the read is audited through `files_read`.

_Avoid_: rules, config

**Verifier**

A prompt persona that filters findings after Merge. It never argues for the change. Behaviour issues get a reachability verdict (`confirmed`, `reachable`, `implausible`, `unreachable`); the burden is on the finding, so one with no trigger path is dropped. Conventions findings get `holds` (the quoted rule applies and is broken) or `drop`. A question whose answer shows a defect with a trigger path becomes an issue (`defect`). Other kinds are kept or dropped with evidence. Not an agent type.

_Avoid_: author, judge, defender

**Fix Preference**

The order for suggested fixes, shared by Reviewers, the Verifier and rs: make the impossible state impossible, else a simple clear error message, else leave it. Never new handling paths, retries, fallbacks, state or configuration.

_Avoid_: defensive coding

**Scout**

A prompt persona and code-review step after Triage. It locates code for the Reviewers, Conventions, Simplicity and the Verifier, and runs the check hints once, producing the **Context Pack**. Read-only; not an agent type.

_Avoid_: recon

**Context Pack**

The Scout's output: `file:line` pointers plus recorded check results, shared by the Reviewers, Conventions, Simplicity and the Verifier. It locates code and is never `code` evidence; its recorded checks may back `test` evidence. Each turn reads every line it quotes.

_Avoid_: context bundle

**Finding Kind**

A finding's classification: issue, suggestion, question, nitpick or praise, combined with **blocking** (the change should not merge until it is resolved). The kind decides how the Verifier treats a finding: issues get a reachability verdict, the rest are kept or dropped. Severity applies to issues only.

_Avoid_: priority, category

**Resolver**

A prompt persona in spec-loop that grills a contradiction, an rs question or a leftover follow-up against `design.md`, `plan.json` and the code, and returns the recommended answer and whether it is within bounds. It answers in the human's place during an unattended run. Not an agent type.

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

A harness's native configuration file (e.g. `opencode.json`, `.claude/settings.json`, `.codex/config.toml`, `.gemini/antigravity-cli/settings.json`, `miso.toml`). The adapter merges Atelier-managed keys into this file without overwriting unrelated user settings.

_Avoid_: client config, IDE config

**Autoresearch Run**

One unattended code-autoresearch loop on a branch `autoresearch/<goal>`, driven by the bundled script. State lives in the git-excluded `.autoresearch/` directory, and the run ends when the script sets a stop reason (budget, time, target, crash streak, changed scripts or plateau).

_Avoid_: optimization session, benchmark run, overnight job

**Experiment**

One hypothesis, one focused code change within scope, and one script measurement that ends in a status (keep, discard, crash, checks_failed, out_of_scope or stopped). Only a keep leaves a commit; every Experiment is logged.

_Avoid_: trial, attempt, iteration

**Primary Metric**

The single number an Autoresearch Run improves, with a direction (lower or higher), printed by `measure.sh`. It is fixed at init and never changes mid-run.

_Avoid_: score, objective function, KPI

**Keep Rule**

The script's decision on an Experiment: keep it if checks pass and the Primary Metric beats the best by more than the minimum delta, or stays within it while deleting net lines. The agent never decides this, so the result cannot be talked into a keep.

_Avoid_: acceptance criteria, merge rule, success condition

## Resolutions

- **Provider** was previously overloaded to mean both the model family for simple harnesses and the OpenCode provider selection. Provider is now always the model-hosting service. It is persisted explicitly in `OpenCodeConfig` (including `google`) and optionally in `SimpleConfig` and `AntigravityConfig` with harness defaults (`anthropic` for Claude, `openai` for Codex, `google` for Antigravity). For OpenCode, the persisted provider seeds slot defaults only; each slot's model ID determines the provider actually used.
- **Harness** was previously conflated with provider. Harness is strictly the target AI client.
- **Skill installation** was previously listed as an adapter responsibility. Skills are installed by the `npx skills` toolchain; the Atelier CLI does not generate skill-related files.
- **Agent discovery** was previously proposed as dynamic scanning of `agents/*.md`. The CLI uses a static list of agent templates; dynamic scanning is not needed for this refactor.
- **AtelierConfig vs HarnessConfig** is now explicit: `AtelierConfig` is the CLI's persisted state; `HarnessConfig` is the harness's native file, written only by the adapter.
- **fileList and remove** use the same canonical list of Atelier-managed files. `fileList` reports existence; `remove` deletes those files.
- **Agent Selection** was previously hard-coded per workflow step (`/code-review` named `oracle` for every reviewer persona). Selection is now explicit and made by the main agent from the kind of work, per `atelier-orchestrator`; skills never name an agent, so descriptions are the routing surface.
- **spec-loop contradictions** previously stopped the run for the human, and `code-review rs` was banned from the loop. spec-loop now resolves them as Unattended Decisions and runs rs with the Resolver answering, repeating rq and rs until no blocking finding remains.
- **Agent Template** set is `sentinel` (read-only recon), `oracle` (critical analysis), `architect` (technical design) and `keymaker` (implementer of settled designs, the only template installed with write access in Codex and Antigravity).
- **Debate** (Author, Rebuttal, Judge) and persona Critics were replaced by slice Reviewers running Reading Procedures, a Conventions reviewer and a reachability-gated Verifier. Reasons: recall falls with diff size, personas raised duplicate concerns, and the Debate cost 10–14 agents for little gain. See [structured-review.md](docs/research/structured-review.md).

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
