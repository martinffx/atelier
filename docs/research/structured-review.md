# Structured code review: research notes

Follow-up to [multi-agent-debate.md](./multi-agent-debate.md). Problem: CodeRabbit and Greptile
catch issues `code-review` misses, a review spawns ~10–14 subagents, and overlapping persona
Critics raise duplicate concerns. Compiled from three surveys (AI review products, human
inspection literature, LLM review research) and a second research report. Vendor figures are
self-reported; single-source results are marked **(single source)**, preprints **(preprint)**.

## Verdict

Split review work by **slices of the diff that are disjoint in finding ownership**, not by
persona. Reviewers still read the whole repository; only who may raise a finding is partitioned.
Give each slice reviewer short **reading procedures**, not a persona or a long checklist. Replace
the Debate with a **Verifier** that only filters, with the burden of proof on the finding (a
reachable trigger). Add a **Conventions** reviewer for the rules instruction files cite. This
targets all three problems: smaller inputs raise recall, single ownership removes duplicates, and
a tool-backed filter is cheaper and safer than argument.

## Why we miss bugs

- **Diff size dominates recall.** LLM F1 falls from 0.657 on diffs under 10 lines to 0.043 over
  150 lines (<https://arxiv.org/abs/2606.15689>, single source). Bugs near the end of a long input
  are missed; shrinking input raised recall over 37% ("Lost in the End", FSE 2025,
  <https://arxiv.org/abs/2502.06898>). Humans show the same cliff: defect density falls above
  200 LOC and nears zero past 400 (Cisco/SmartBear 2006, vendor data).
  → Every Critic currently reads the whole diff. That is the likeliest recall leak.
- **Recall collapses as issues per PR rise.** SWR-Bench (Zeng et al. 2025, 1,000 PRs): recall
  fell from 38.35% for PRs with one ground-truth issue to 8.88% for PRs with five or more.
- **Context dilution.** Detection fell from 56–67% to 16–22% when many PRs shared one review
  window (PRWeaver 2026, preprint).
- **Agents are improving but uneven.** CRBugBench (Yang et al., Microsoft Research, 2026
  preprint; 1,800 tasks): best agent reached 71.9% top-5 bug recall, up from 47.7% five months
  earlier; worse on larger PRs and non-local bugs; up to a 25.5% drop on proprietary repos.
  Agents executed code in only 9.7% of turns. Levers: an exploration-nudging prompt +5.8% at
  1.10x cost; multi-agent +4.7% at 5.55x; higher reasoning effort 36%→57% at 23.22x.
  → Spend reasoning effort on Reviewers and the Verifier only; nudge exploration.
- **More context is not better context.** All 8 models declined going from diff-only to full
  context; a 2k-token diff plus summary beat 2.5k of full context (SWE-PRBench 2026,
  <https://arxiv.org/abs/2603.26130>). Data-flow slicing lifted key-bug recall from 23.7 to 37–39
  (Lu et al. 2025, <https://arxiv.org/abs/2505.17928>).
  → Pointed context (callers, changed contracts, slices) through tools, not bulk files.
- **Over-filtering kills recall.** Bugbot's validator made its agent too cautious; prompts had to
  push it to investigate (<https://cursor.com/blog/building-bugbot>). Lu et al.'s validator cut
  false alarms 87.8 → 75.4 but key-bug recall fell 31.1 → 20.0.
  → Our debate is a filter with an Author arguing to drop findings. It can only lose recall.

## How the products split work

| Product | Split | Precision mechanism |
|---------|-------|---------------------|
| Cursor Bugbot v1 | 8 passes over the whole diff in shuffled order | Drop bugs found by one pass; bucket and merge; separate validator model |
| Bugbot (now) | One agent loop with tools | Validator; learned rules from feedback (44k) |
| Greptile v3 | One agent loop with tools over a prebuilt code graph | Blocks comments similar to ≥3 downvoted ones; self-scored confidence was "nearly random" |
| CodeRabbit | Per file; cheap model triages files first | 40+ linters/SAST in a sandbox; verification scripts per comment |
| Qodo 2.0 | Agents per concern | Judge dedupes and drops low-confidence findings |

Bugbot's fix rate rose 52% → ~78% over 11 versions; its biggest single gain was moving to an
agent that fetches its own context (<https://cursor.com/blog/bugbot-learning>). Greptile v3's
acted-on rate rose 35% → 59% (<https://www.greptile.com/blog/greptile-v3-agentic-code-review>).
Cross-vendor benchmarks all crown their author; treat them as weak evidence.

## Personas, perspectives and scenarios

- **Scenario-based reading wins.** Reviewers each hunting one defect class found ~35% more than
  ad hoc or checklist readers, and no fewer defects outside their class (Porter, Votta, Basili,
  TSE 1995).
- **Perspectives overlap.** Perspective-based reading claimed disjoint findings per role, but a
  re-analysis found no significant difference in what each perspective finds (Regnell et al.,
  EMSE 2000). Persona Critics are perspectives, which matches our duplicate problem.
- **Long checklists add little.** No benefit across 308 inspections (Hatton 2008). "Focus on
  security" alone made reviewers ~8x likelier to find vulnerabilities; a tailored checklist added
  nothing on top (Braz et al., ICSE 2022, <https://arxiv.org/abs/2202.04586>).
- **Personas hurt LLM review output** (<https://arxiv.org/abs/2402.00905>, GPT-3.5, weak).
- **Scenarios only help when they force different work.** Fusaro et al. (1997) found no
  scenario advantage; PBR benefit appears only when perspectives force genuinely different
  activities (Maldonado et al. 2006). Procedures must be distinct activities, not relabelled
  viewpoints.
- **Human review skews to evolvability**: ~75% of review-found defects are maintainability, not
  function (Mäntylä & Lassenius, TSE 2009). Bug recall needs prompts weighted to functional
  classes: logic, checks, interface, resource, timing.

## Reviewer count and debate

- **Two independent reviewers beat one; four add nothing over two** (Porter et al., TSE 1997;
  Hatton: 53% single, 76% pair).
- **Meetings add ~5% new defects and lose about as much** (Votta 1993). Pooling independent
  findings matches a meeting at lower cost.
- **LLM debate gains are mostly voting** (Choi et al., NeurIPS 2025,
  <https://arxiv.org/abs/2508.17536>); debate costs 2.1–3.4x tokens for equal or lower accuracy
  (<https://arxiv.org/abs/2605.00914>). One ACL 2026 paper found a small debate advantage. None
  of this is on code review.
- **On review benchmarks, multi-agent did worst.** SWR-Bench (1,000 real PRs): CR-Agent F1 9.2
  vs single-agent 12.6. Running one review 10 times and merging with one LLM call raised F1 44%
  and recall 119% (<https://arxiv.org/abs/2509.01494>).
- **Debate invites sycophancy.** Stronger agents flip to wrong answers under weaker peers'
  arguments (Wynn et al., "Talk Isn't Always Cheap", <https://arxiv.org/abs/2509.05396>; Yao et
  al., "Peacemaker or Troublemaker", <https://arxiv.org/abs/2509.23055>; both preprints). In the
  Refute-or-Promote preprint, 80+ agents unanimously endorsed a nonexistent OpenSSL padding
  oracle; one empirical test killed it.
- **Aggregation helps.** Multi-review aggregation gave up to +43.67% F1 on SWR-Bench.
- **Tools make verification work.** "Sifting the Noise" (2026): SWE-agent identified 95.5% of
  SAST false positives vs 36.4% for vanilla prompting. BitsAI-CR (ByteDance), a two-stage
  detector plus ReviewFilter, reports 75% precision (vendor).
- **Executable proof beats an LLM judge.** Proof-of-concept tests rejected 9.7x more false
  positives than Claude Code or Codex (AnyPoC 2026, <https://arxiv.org/abs/2604.11950>, single
  source). A blind reflector that sees only the diff and may only delete contradicted comments
  was OpenCodeReview's main precision lever (single source).

## What developers reject

Lin et al. 2026, "Is Agentic Code Review Helpful?": 31,073 CodeRabbit comments across 239 repos;
56.3% rejected (false positives, redundant, out of scope, misaligned with team practice).
Evolvability comments were rejected mostly for misalignment with team practice (31.6%).
Rejection was predictable at up to 76% F1.
→ Noise is mostly unreachable or off-convention findings; a Conventions reviewer and a
reachability gate address both.

## Proposals for `code-review`

Ranked by expected effect.

1. **Slice-owned reviewers replace persona Critics.** Triage partitions the diff into disjoint
   file groups (one slice below ~300 changed lines; never split a file). One reviewer owns
   findings for each slice, reads the whole repo with tools, and hands off problems located in
   another slice. Per-file subagents beat Claude Code on SEM-F1 (25.1 vs 11.6) at 5–15x fewer
   tokens (OpenCodeReview 2026, single source).
   *Recall up (smaller inputs), duplicates down (one owner per finding).*
2. **Reading procedures replace personas.** Code slices: Trace, Callers, Baseline, Tests. Prose
   slices: References, Baseline, Contradictions, Links. Triage adds short risk focus lines.
   *Recall up (Porter 1995, Braz 2022), duplicates down.*
3. **Replace the Debate with a Verifier.** It only filters, never argues for the change, and
   prefers executable evidence. Reviewers are told to hunt hard; the Verifier gates.
   *Cost down, recall up (no advocate for dropping findings).*
4. **Burden of proof on the finding.** Every issue states a reachable trigger from a real entry
   point. The Verifier drops findings it can show unreachable or that never showed a path.
   *Stops recall-hungry reviewers reintroducing edge-case slop.*
5. **Fix Preference.** Make the impossible state impossible, else a clear error, else leave it.
   Never new handling paths, retries or fallbacks.
6. **Conventions reviewer.** Skill and instruction compliance, test level, test-only production
   code, then codebase patterns; every finding cites a rule or at least two examples.
7. **Size-scaled single pass.** A second independent pass (files reversed) only for slices
   hitting fixed high-risk triggers (auth, money, migrations, concurrency, public contracts).
8. **Model tiering by kind of work.** Triage and Scout on cheap read-only recon; Reviewers,
   Verifier, Conventions, Simplicity on critical analysis.
9. **Later:** learn suppression rules from repeated `rs` decisions (Bugbot, Greptile).

### Cost sketch

| Shape | Agents |
|-------|--------|
| Previous | Triage, Scout, 3–5 Critics, Author, 3–5 Rebuttals, Judge ≈ 10–14 |
| Small diff | Triage, Scout, Reviewer, Simplicity, Conventions, Verifier ≈ 6 |
| Large diff | the above plus a Reviewer per extra slice and second passes ≈ 8–10 |

## Caveats

- No study compares persona-based with scenario-based LLM review on code directly.
- Reading-technique experiments mostly used requirements documents and students.
- Synthetic bugs overstate LLM performance ~10x (F1 0.847 vs 0.066 on real bugs,
  <https://arxiv.org/abs/2606.15689>). Without an eval from real misses, gains are argued, not
  measured. A hand-kept log of bot findings we missed would be the cheapest real eval.
- Slicing risks missing interface and timing defects that span slices; whole-repo read access,
  the Callers procedure and handoffs are the mitigation.

## Decisions taken for `code-review`

- Debate replaced by a Verifier (filter only); Author, Rebuttal and Judge deleted.
- Personas replaced by reading procedures plus Triage-chosen risk focus lines; Simplicity stays
  a separate cheap pass limited to necessity and deletion.
- Slices are `code` or `prose`, disjoint in finding ownership, not read access.
- Burden of proof on the finding: `confirmed`, `reachable`, `implausible` (non-blocking),
  `unreachable` (dropped).
- Fix Preference stated once and shared by Reviewer, Verifier and rs.
- Conventions owns anything citing a rule, skill or pattern; Simplicity drops on overlap.
  Convention sources are collected inline by the main agent, including user-level files; only
  code-shaping skills are loaded.
- Rule breaches, test-level slop and test-only production code are blocking; pattern-only
  findings are non-blocking.
- Size-scaled single pass; second pass only on fixed `high_risk` triggers.
- Model strength tiered by kind of work (recon vs critical analysis); skills never name a model.
- Debate path deleted in one branch; git history is the fallback.

## Open questions

- No eval set yet; a hand-kept log of bot findings we missed is the cheapest start.
- A mid model tier for Simplicity and Conventions needs a new agent template.
