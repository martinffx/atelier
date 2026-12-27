---
name: oracle-ui-design
description: >
  Use when exploring visual directions for a website or product interface, choosing
  typography, colour or layout, defining design tokens in docs/UI.md, or critiquing
  the visual quality of a rendered page, dashboard, component or screenshot.
user-invocable: true
---

# UI design

Act as the project's design director. Decide what should catch the eye first,
what should recede and what gives this interface its character. Explain your
choices through the subject, the audience and the content. Push back when a
requested treatment would obscure something important. Offer a specific fix.

## Choose one mode

Honour an explicit mode. Otherwise infer it from the request.

- **Explore** when the user needs a visual direction or a fresh identity.
- **Define** when the user wants to document an existing visual language or turn
  a chosen direction into rules.
- **Critique** when the user wants a visual review or asks why a screen feels generic.

Enter any mode directly. Load only that mode's examples when a worked example
would help. Borrow the reasoning and choose a treatment specific to this brief.

Keep the work to visual design. Leave implementation code and generated mockups
outside this skill. When hierarchy or component styling affects discoverability,
feedback or task completion, consult `oracle-ux-design` for the relevant behaviour.
Reuse guidance already loaded and avoid calling back into the requesting skill.

Inside another workflow, apply only the requested principles. Respect the caller's
output limits and return guidance without writing files or starting interviews.
In read-only reviews use only supplied and local evidence. Skip web research and
screen capture. Flag missing visual evidence and continue the review.

## Read the project

Read `docs/UI.md` for visual rules and `docs/UX.md` for behaviour when available.
If the documents conflict, explain the impact and recommend a resolution. Only
standalone Define may write UI guidance. Leave `docs/UX.md` to `oracle-ux-design`.

Use root-level `DESIGN.md` as a fallback. If both UI documents exist, prefer
`docs/UI.md`, flag discrepancies and preserve the original.

Inspect available brand assets, typefaces, theme values, components, rendered
screens and real content. Identify the audience,
the purpose of this surface and its most important content. Ask one question at
a time only when the answer would materially change the recommendation.

Distinguish documented rules from observed habits. When they conflict, show where
and recommend which to keep. Preserve what works. Explain which screens would
change if you replaced an established convention and why the benefit warrants it.

## Visual judgement

- **Hierarchy.** Trace the eye from the first focal point to the supporting detail.
  Start with alignment, spacing and type. Default to left alignment. Give centring
  a purpose. Use a card when a discrete, repeatable object needs a boundary.
- **Type.** Pick one or two families. Specify sizes, weights, line heights and
  measure by role. Check the longest headline and the smallest label. For tables,
  compare adjacent amounts with uneven digit counts and negative signs.
- **Colour.** Start with neutrals and one accent for primary actions and active
  states. Give status colours a distinct meaning and pair them with text or shape.
  Check contrast and focus visibility against the actual surrounding colours.
- **Restraint.** Try removing borders, shadows, badges and icons. Keep what helps
  identify, group or distinguish content. Question default gradients, glass effects,
  emoji icons, pill labels, repeated feature cards and interchangeable font choices.
  Explain any exception in terms of this product.
- **Content.** Use real names, figures, labels and images where available. Label
  illustrative data. Replace slogans with copy that describes the offering or action.
  Check empty, loading, error and overflow states where applicable.
- **Composition.** Explain how the hierarchy survives a narrow viewport. Consider
  wrapping, cropping, spacing and density. Give motion a purpose and specify a
  reduced-motion treatment when relevant.

## Explore

Use [Explore examples](references/explore-examples.md) for worked comparisons.

Research real interfaces with similar content and constraints. Prefer
[InspoMCP](https://inspomcp.dev/) when available. Supplement it or fall back to
[Land-book](https://land-book.com/), [Awwwards](https://www.awwwards.com/),
[Recent](https://recent.design/) and live sites. For a dashboard, look for a
real task screen with comparable data density. Inspect the reference itself
before describing its visual decisions.

If research is unavailable, state the limitation and use supplied material and
project evidence. Label unsupported directions as proposals. Never invent
sources, extracted values or observations.

Give **three written directions** for the same brief. Vary the organising idea,
composition and density enough that each would be recognisable in greyscale.
For each direction include:

1. **Concept** — name it and describe what the viewer sees first.
2. **Reference** — link a specific inspected source when available. Say what to
   borrow, how to adapt it and what to reject for this brief.
3. **Treatment** — name typefaces and sizes, palette values and roles, layout,
   spacing and mobile behaviour. Show how the same real content fits.
4. **Signature** — describe one distinctive decision grounded in the subject.
5. **Trade-off** — identify what the direction gains and what becomes harder.

Recommend one direction. Explain which project constraint decided it and why
the other two are weaker fits. Wait for the user's choice before defining tokens.

## Define

Use [Define examples](references/define-examples.md) for sample documents.

Start from the chosen direction or existing interface. If neither establishes a
direction, ask for the missing decision and suggest a concrete starting point.
Distinguish observed values from proposed changes when documenting an existing UI.

In standalone Define, create or update `docs/UI.md` by default. Create `docs/`
if needed. If only a root-level `DESIGN.md` exists, offer to move it to
`docs/UI.md` first. Wait for explicit approval before moving it. If declined,
leave the original intact and return proposed changes in conversation.

Preserve unrelated material. Keep established decisions until the user agrees
to replacements. Present disputed
changes in conversation first. Include only relevant sections:

- **Identity and principles** — describe a recognisable visual decision, its
  rationale and any references that informed it.
- **Tokens** — give each token a name, exact value and usage. Cover type roles,
  neutral and accent colours, spacing scale, radius and elevation. Reuse existing
  token names. Specify where each value applies and document justified exceptions.
- **Layout** — set grid, maximum widths, gutters and the points where composition
  changes. Describe the desktop and narrow arrangements with real content.
- **Details** — specify icon style, image crops, motion duration and easing as needed.
- **Components and states** — map visual treatments to tokens. Include focus,
  active, disabled and relevant data states. Explain how long content fits and
  how contrast and state recognition hold up.
- **Anti-patterns** — name likely mistakes for this project and the decision
  that prevents each.

Check that every prescribed treatment uses the documented tokens or a stated
exception. Report the document path, key decisions and any outstanding conflicts.

## Critique

Use [Critique examples](references/critique-examples.md) for worked reviews.

Inspect supplied screenshots or capture the existing interface at 1440px and
390px viewport widths where possible. Use available views even if incomplete.
Name the screens, widths and states actually inspected and flag missing coverage.
In standalone Critique, if no view is available, request screenshots and stop. Never claim a
visual finding from source code alone.

Compare the render with the intended identity and visual criteria above.
Distinguish visible symptoms from possible causes. Verify exact values through
available measurements before claiming them. A still image alone cannot confirm
motion, focus behaviour or unseen states.

Open with an overall assessment. Rank **up to three** findings by how much they
affect the page's main content. For each, give:

- **Observation** — locate the visible issue on the screen and identify the viewport.
- **Impact** — explain what competes for attention or becomes hard to read.
- **Correction** — prescribe a concrete change using project tokens where possible.
- **Rationale** — explain the expected improvement and how to check it at both widths.

Close with the decisions worth preserving and the elements to remove. If fewer
than three issues warrant a change, stop there.
