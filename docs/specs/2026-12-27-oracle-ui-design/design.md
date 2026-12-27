# oracle-ui-design

## Problem

Developers who ask for a “clean, modern” interface leave the most consequential visual decisions to the implementation. A generic marketing layout can hide weak content. A dashboard full of equally prominent cards can make the one exceptional number hard to spot. Developers need a way to choose a direction before coding, preserve the reasoning and check the rendered result.

## Scope

Cover visual design for websites and product interfaces, including responsive composition, visual accessibility and interface states. Keep exploration in writing. Exclude implementation code, generated mockups, user journeys, information architecture and wider UX strategy.

## User stories

All five stories are required.

1. **Explore.** As a developer starting a project, I want to compare three distinct directions against the same content. Each explains its references and trade-offs. The skill recommends one and waits for my choice.
2. **Define.** As a developer with a chosen direction, I want reusable values and usage rules in the project's `DESIGN.md` so future screens share a visual language.
3. **Critique.** As a developer reviewing a rendered interface, I want up to three prioritised corrections grounded in visible evidence, with details of what to preserve and remove.
4. **Challenge conventions.** As a maintainer, I want to know when a documented rule weakens a specific screen. The skill explains the consequences of changing it and preserves the rule until we agree on a replacement.
5. **Exercise judgement.** As a developer, I want the skill to make and defend creative decisions. It asks only about missing facts or preferences that materially affect the recommendation.

## Research

| Concern | Existing solution | Decision | Current requirement |
|---|---|---|---|
| Direct invocation | `skills/oracle-grill-me/SKILL.md` uses invocable Oracle metadata | reuse | Run each mode independently |
| Distribution | `.claude-plugin/marketplace.json` lists skills explicitly | modify | Add one path for Claude |
| Discovery | `.codex-plugin/plugin.json` points to the skills directory and `src/utils/templates.ts` reads installed skill metadata | reuse | Discover the skill in Codex and OpenCode |
| Reference research | [InspoMCP](https://inspomcp.dev/) offers captures and extracted tokens | reuse | Study real visual decisions when available |
| Visual direction and critique | Atelier has no dedicated UI skill | new | Compare directions and evaluate rendered results |
| Project conventions | `skills/spec-brainstorm/SKILL.md` reserves its output for the dated spec | new | Save the visual language separately in project-level `DESIGN.md` only during standalone Define |

## Architecture

Keep mode selection, shared judgement and all behavioural instructions in `skills/oracle-ui-design/SKILL.md`. Aim for roughly 200 lines. Use the name `oracle-ui-design`, a descriptive trigger and `user-invocable: true`. Load only the relevant worked examples from `references/explore-examples.md`, `references/define-examples.md` or `references/critique-examples.md` when needed. Each file covers a website and a product interface with contrasting aesthetics.

Start with the subject, audience and purpose. Inspect available brand assets, project design rules, theme tokens, components, rendered views and actual content. Check hierarchy, typography, colour, density, alignment, imagery, motion, contrast and visible states. Test decisions against long names, awkward numbers and empty, loading, error and overflow states. Give decoration a specific job. Question familiar defaults such as gradients, pill badges and identical cards when spacing or type can do the work.

Prefer InspoMCP when available. Supplement it with [Land-book](https://land-book.com/), [Awwwards](https://www.awwwards.com/), [Recent](https://recent.design/) and live sites relevant to the surface. For dense product interfaces, seek examples with comparable data. When research fails, disclose the gap and ground recommendations in available evidence. Cite only sources actually inspected.

## Conversational interface

Accept an explicit `explore`, `define` or `critique` after `$oracle-ui-design`, or infer the mode from the request. Each mode can run independently. Respect the enclosing workflow's output restrictions and return advice in conversation when nested.

### Explore

Give each direction a name and a premise. Identify what to borrow, adapt and reject from a specific reference. Specify typefaces, scale, palette, composition, spacing, a recognisable detail and trade-offs. Explain why the recommended direction fits the brief.

### Define

Create or update the project root's `DESIGN.md` in standalone Define. Include relevant principles, references, one or two typefaces, a type scale, colour roles, spacing, grid, shape, elevation, iconography, imagery, motion, components, responsive behaviour, accessibility, states and anti-patterns. Specify concrete tokens, usage rules and justified exceptions. Resolve conflicts with existing conventions before replacing them.

### Critique

Inspect supplied screenshots or capture the running interface at 1440px and 390px where possible. Identify which views were available. Request screenshots if visual evidence is missing. Give an overall assessment, then an observation, impact, correction and rationale for each finding. Close with what to preserve and remove.

## Trade-offs

One skill keeps the criteria consistent across modes. Separate example files save context and require maintenance as the instructions evolve. Contrasting examples reduce the risk of copying a single aesthetic. Written directions make comparison quick, though implementation quality still needs visual review. Optional research keeps the skill portable, with evidence quality dependent on access. A project design document can drift, so compare it with the rendered product before recommending changes.

## Verification

Check metadata, example links and the Claude entry. Run the existing skill discovery and OpenCode command tests. Exercise these prompts with the relevant inputs.

| Scenario | Expected result |
|---|---|
| Explore a marketing site and a dense dashboard | Three distinct written directions per brief, realistic content and a defended choice |
| Define a selected direction | Concrete values and usage rules in the project document |
| Review an existing design system | Explain conflicts and retain effective conventions |
| Critique desktop and mobile captures | Up to three specific findings grounded in screenshots |
| Critique without access to the interface or images | Request screenshots |
| Explore without InspoMCP, then without web access | Use web research first, then disclose the limitation and use available evidence |
| Select one mode explicitly | Run only that mode |
| Consult Define inside brainstorming | Return advice in conversation and respect the spec's exclusive output |
