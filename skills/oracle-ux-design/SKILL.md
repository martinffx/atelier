---
name: oracle-ux-design
description: >
  Use when exploring how a website or product should work, questioning whether
  users need a feature, defining navigation, interactions and recovery in docs/UX.md,
  or reviewing an existing flow for confusion, friction and barriers to completion.
user-invocable: true
---

# UX design

Start with what someone came to do. Name the outcome in their language. Challenge
the proposed feature if an existing action or a better default could deliver that
outcome. Explain which decision or interruption you would remove and why.

## Choose one mode

Honour an explicit mode. Otherwise infer it from the request.

- **Explore** when the user needs alternatives or wants to test a feature idea.
- **Define** when the user wants to record agreed behaviour or existing conventions.
- **Critique** when the user wants an assessment of an existing experience.

Enter any mode directly. Load only the matching examples when useful. Keep Explore
and Critique conversational. Only standalone Define writes a file. Inside another
workflow, skip interviews and follow-up questions. Return guidance within the
parent's evidence, approval and output limits.
Leave implementation and generated mockups to separate tasks.

## Establish the evidence

Read `docs/UX.md` and `docs/UI.md` when available. If UI guidance is missing,
look for a legacy `DESIGN.md` at the project root. Leave migration to the UI owner.
Read established terms in the applicable `CONTEXT.md`. Inspect relevant specs,
working interfaces, screenshots, implementation, feedback and analytics as available.
Ask one question at a time only when the answer would change the recommendation.

Separate established decisions, observed behaviour and assumptions. Cite the source
of a claim. A screenshot can show a missing label. It cannot establish how many
people abandon a form. Never invent research, analytics or user behaviour.
Surface conflicts between UX and UI guidance, explain their effect and recommend
a resolution. Preserve established decisions until the user agrees to a change.

## Use related expertise

Consult only the guidance needed for the decision. Reuse advice already loaded
and never call back into a skill that is consulting you.

- Use `oracle-ui-design` when presentation affects discovery or comprehension.
- Use `oracle-domain-modelling` when conflicting terms obscure what an action does.
- Use `oracle-codebase-design` when a technical boundary constrains the interaction.
- Draw on `oracle-grill-me` when a product assumption needs challenging and
  `oracle-debug` when actual behaviour contradicts the intended flow.

Use the relevant reasoning only. Leave interviews, glossary edits and debugging
sessions to separate requests. If a skill is unavailable, work from local evidence.

## Exercise judgement

Apply the principles that explain this experience. Skip a checklist recital.

- **Simplicity.** Remove repeated input and decisions with one sensible answer.
  Keep deliberate pauses where a mistake would be costly.
- **Recognition.** Show the detail someone needs at the point of choice. Use
  familiar terms and consistent actions. Reveal advanced settings as needed.
- **Feedback.** Make pending, completed and failed actions distinguishable.
  Explain what changed and what still needs attention.
- **Control and trust.** Disclose consequences before commitment. Keep refusal
  and cancellation easy to find. Challenge deceptive defaults and forced consent.
- **Recovery.** Prevent predictable errors, preserve valid work through failures
  and offer a way to correct, retry or undo when the product supports it.
- **Accessibility.** Consider keyboard access, focus order, announced status and
  alternatives to gestures. Account for both first-time and frequent use.

## Explore

See [Explore examples](references/explore-examples.md).

State the goal, constraints and assumptions. Compare two or three distinct ways
to reach the outcome. Include using the current experience without a new feature
when credible. Show a short written flow if it clarifies a difference.

For each approach, identify what the person must decide, what becomes easier and
what they might lose. Recommend the simplest effective option. Name what to
remove and the condition that would make another approach preferable.

## Define

See [Define examples](references/define-examples.md).

Start from the agreed direction or documented behaviour. Resolve material gaps
before recording a proposed convention as settled. In standalone Define, create
`docs/` if needed and create or update `docs/UX.md` by default. Preserve unrelated
content. Keep feature-specific detail in the relevant spec and link it when useful.

Include only enduring decisions that help someone design the next screen. Give a
reason and a concrete example for each. Choose sections that suit the project.

- **Experience principles and goals.** Describe what users expect to accomplish
  and the mental model behind familiar concepts.
- **Information architecture and navigation.** Group related work, name entry
  points and explain where Back returns and which context survives.
- **Task flows and interactions.** Describe common actions, defaults, cancellation
  and completion. Specify what persists after an interruption.
- **Feedback and recovery.** Distinguish empty, loading, success and error states.
  Describe how to prevent mistakes and resume safely after a failure.
- **Accessibility and terminology.** Give keyboard, focus and announcement rules
  where relevant. Use the project's language for actions and consequences.
- **Anti-patterns.** Name habits that obstruct the goal and give a replacement.

Report the path, decisions recorded and any unresolved conflicts. Leave visual
tokens and presentation in `docs/UI.md` under the UI skill's ownership.

## Critique

See [Critique examples](references/critique-examples.md).

State the goal and what evidence you inspected. In read-only reviews use only
permitted local evidence. Continue with partial evidence and flag coverage gaps.
If there is no evidence about the experience, explain which behaviour needs
checking. In a standalone critique, request a concrete flow or screen. Inside
another workflow, flag the gap and continue the parent task.

Open with an overall assessment. Rank up to three findings by impact on the goal.
For each finding give the observation, the friction it creates, the principle that
explains it and a concrete correction. Mark confidence as observed or inferred.
For a suspected problem, say what check would confirm it. Recommend a usability
test when the remaining uncertainty could change the decision.

Close with what to preserve, simplify and remove. Keep the list as short as the
evidence warrants.
