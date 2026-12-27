---
name: atelier-orchestrator
description: >
  Skill routing and workflow orchestration. Selects Inline Plan or Spec-backed Plan, routes
   to the correct workflow skill, and manages transitions between phases. Use when starting
  any conversation or task to determine which planning mode and skill apply.
user-invocable: false
---

# Planning Workflow

Before responding or acting, check whether a skill applies. If one does, invoke it and follow
it. Don't skip this because the task looks simple. If an invoked skill turns out not to fit,
you don't need to follow it.

## The One Rule

**When an implementation choice exists, never write code until the human has reviewed and
approved a written plan.** Exact mechanical changes may use the exception below.

The plan may be inline in the conversation or backed by persisted spec artifacts. Select
the mode before invoking an artifact-producing skill, state the choice with one brief
reason, and let the human override it.

## Governing Principles

Invoking a skill selects relevant guidance. It does not make every pattern in every loaded
skill part of the solution. Existing source, explicit requirements, and the smallest correct
change determine which patterns apply.

Begin with the current design and the minimum behavior-preserving change. Product,
infrastructure, and architectural expansion require explicit scope. Keep **ponytail** active
throughout development when it is available or required by the repository. When
available, keep **writing-clearly-and-concisely** active whenever writing or editing prose for
humans, and apply **humanizer** in embedded mode before returning or persisting that prose.

## Planning Modes

### Inline Plan (default)

Use for bounded, well-understood work, including ordinary features, bug fixes, refactors,
configuration changes, and multi-file changes. Route to **spec-plan** with Inline mode
explicitly selected. It presents a concise plan in conversation, creates no planning artifacts
or tracker entries, and stops for approval. Approval ends the `spec-plan` invocation. A later,
explicit implementation request may implement the plan directly; do not invoke
`spec-implement`, `spec-finish`, or `code-subagents` for Inline work.

Direct Inline implementation must:

- Avoid main/master unless the human explicitly permits it
- Stay within the approved scope and files
- Run every validation item in the approved plan
- Name any god module the change grows (see `oracle-codebase-design`), and run the spec-plan
  Challenge Gate when it does
- Review the final diff for unintended changes
- Do not commit, push, or open a PR without explicit human instruction

When in doubt, choose Inline Plan. File count and estimated duration alone do not make work
spec-worthy.

### Spec-backed Plan

Use when at least one concrete signal exists:

- The human explicitly requests a spec or durable planning artifacts
- Requirements or boundaries need discovery before planning
- The work materially changes architecture, public contracts, data models, or cross-system behavior
- Multiple dependent subsystems need decomposition and dependency tracking
- The plan must survive the conversation for handoff, audit, or multi-person coordination
- The work adds state, handlers or a new responsibility to a god module (see
  `oracle-codebase-design`)

Route through **spec-brainstorm**. This mode produces:

```
design.md    ← spec-brainstorm (requirements + research + architecture)
plan.json    ← spec-plan (tasks, dependencies, delivery)
```

Each skill produces only its declared output and stops. The human starts the next phase with a
separate request.

Do not infer substantial work from size alone. If no concrete signal applies, use Inline Plan.

## Skill Routing

```
atelier-orchestrator → Select and announce planning mode
spec-brainstorm   → Spec-backed discovery + design → only design.md → stop
spec-plan         → Inline conversation or only plan.json → stop
spec-implement    → Execute approved Spec-backed Plans; track tasks
spec-finish       → Post-implementation validation for Spec-backed Plans
spec-loop         → Deliver every planned PR unattended and verify CI
code-subagents    → Parallel dispatch for Spec-backed Plan tasks
code-autoresearch → Unattended metric-driven experiment loop
```

### Ordinary bounded work

```
spec-plan (Inline mode) → approval → STOP
new implementation request → implement directly
```

### Substantial work or explicit spec request

```
spec-brainstorm → design.md → STOP
new spec-plan request → plan.json → STOP
new spec-implement request → implementation → spec-finish
new spec-loop request → unattended implementation → spec-finish per PR → verify CI
```

### Truly mechanical change

A typo or exact single-line replacement may skip planning when there is no implementation
choice to review. If any choice exists, use an Inline Plan.

## Delegation

Delegate bounded, read-only work to a subagent when it would otherwise flood the main context:
wide codebase research, finding comparable code, or independent review. Ask for a concise,
file:line-cited summary, and read the key cited files yourself before deciding. Do not delegate
interviews or design dialogue with the human, lookups of a few files, or stateful debug loops.

Delegate implementation too. Once the design is settled, implementation batches go to
**Keymaker** subagents through **code-subagents**; the main conversation edits code directly
only for trivial or mechanical changes and debugging loops.

Every subagent launch must explicitly select an agent. Match the work to the descriptions of
Atelier's agents (Sentinel, Oracle, Architect, Keymaker) and choose one. Match the stakes as well
as the kind: routine analysis goes to the cheaper analyst, and high-stakes analysis to the
stronger one. Never launch without a
selection or rely on the harness default. Exception: design-sensitive implementation may use the
harness's general agent. If Atelier's agents are not installed, explicitly choose the closest
available agent by description and state the choice in the output.

### Parent context

The main conversation holds the human's decisions and is the scarcest context. Quality degrades
as it grows, and compaction loses detail. Keep it lean:

- Send work that produces bulky output to subagents and keep only their summaries. That covers
  broad search, test and build runs, log reading, and implementation batches through
  code-subagents.
- Read only the ranges you need, don't re-read files, and don't paste large outputs back.
- Persist decisions and progress to the plan or spec artifacts, so compaction or a fresh session
  loses nothing.
- Compact deliberately at phase boundaries (plan approved, batch done, before re-planning) with
  the harness's compact command and a focus, or start a fresh session. Don't wait for the automatic trigger mid-task.

## Hard Transitions

| After completing... | Next step |
|---------------------|-----------|
| spec-brainstorm | Stop; wait for a separate spec-plan request |
| approved Inline Plan | Stop; wait for a separate implementation request |
| approved Spec-backed Plan | Stop; wait for a separate spec-implement or spec-loop request |
| spec-implement | spec-finish |
| spec-loop | Run spec-finish inside the loop for each PR and verify CI on all planned PRs |

Do not begin implementation without an approved written plan. Spec-backed work must not
jump from research to implementation.

`spec-brainstorm` and `spec-plan` are terminal within their invocation. They must not chain into
the next workflow skill, even when the original request asks for multiple phases at once.

## Iteration Patterns

After **spec-loop** startup approval, its unattended policy governs every invoked skill.
Route blockers and repeated failures to a fresh Resolver. The prompts to re-plan, escalate
or ask for approval below apply only to interactive runs.

The workflow is not purely linear. Expect backflows:

### Research → Research (discovery loop)
- Brainstorm reveals new requirements → loop back to discovery phase
- Human adds new scope mid-brainstorm → continue discovery

### Plan → Research (design flaw)
- Planning reveals design assumptions are wrong → back to brainstorm
- Tasks can't be decomposed without more context → back to brainstorm

### Implement → Plan (material changes)
- A minor deviation may be recorded inline and reflected in the plan when it does not change
  approved behavior, scope, architecture, public contracts, or major dependencies.
- Material missing work or an unplanned dependency → revise the active plan and get approval.

### Implement → Research (fundamental issue)
- Inline planning or implementation develops substantial needs → ask the human whether to
  switch to a Spec-backed Plan
- Implementation reveals spec-backed design is fundamentally wrong → back to brainstorm

### Finish → Implement (bugs found)
- Validation finds bugs → back to implement
- Tests failing → back to implement

### When to escalate
In interactive runs, if you loop 2+ times on the same issue, stop and ask the human:

> "We've looped on [issue] twice. Should we reconsider the approach?"

## Red Flags — You Are Rationalizing

| What you're thinking | Why it's wrong |
|----------------------|----------------|
| "This is too simple for a persisted spec" | Use an Inline Plan instead |
| "I already know how to do this" | Knowing how ≠ having the human's approval for how |
| "The human seems impatient" | Wasting time on wrong code is worse than planning |
| "I'll just do a quick prototype" | Prototypes become production. Plan it. |
| "I need to explore the code first" | Gather enough context for an Inline Plan; use brainstorm only when discovery is substantial |
| "Let me just fix this one thing" | One thing becomes three. Plan it. |
| "I can plan in my head" | Plans in your head can't be reviewed or annotated |
| "This is just a refactor" | Refactors still need at least an Inline Plan |
| "I'll write the plan after" | Post-hoc plans are fiction. Plan before. |
| "I need more context first" | Skills tell you HOW to gather context. Check first. |
| "The spec workflow is overkill" | It may be. Default to an Inline Plan unless substantial-work signals exist. |
| "I know what that skill says" | Skills evolve. Read current version. Invoke it. |
| "This feels productive" | Undisciplined action wastes time. Skills prevent this. |

## Skill Types

**Process skills** (spec-brainstorm, spec-plan, spec-implement, spec-loop, spec-finish): Follow exactly.
Don't adapt away discipline.

**Knowledge skills** (oracle-grill-me, oracle-domain-modelling, oracle-codebase-design, oracle-ui-design,
oracle-ux-design): Adapt principles to
context. These inform decisions within the workflow.

Use `oracle-ux-design` for user flows and interaction behaviour, `oracle-ui-design` for visual
presentation. Use both only when the decisions overlap. Skip both for backend-only work.
Reuse loaded guidance. Nested consultations respect the caller's scope and approvals and
return advice without starting a separate interview or writing design documents.

**Discipline skills** (oracle-debug): Strict methodology that must be followed
exactly — no adaptation that bypasses root-cause investigation.

Process skills come first. Knowledge skills get invoked by process skills when needed.

## User Instructions

"Add X" or "Fix Y" doesn't mean skip workflows. Instructions say WHAT, not HOW.
The skills define HOW.
