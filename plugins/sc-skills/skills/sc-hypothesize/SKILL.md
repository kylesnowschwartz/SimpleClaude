---
name: sc-hypothesize
description: Generates competing approaches, tests them against constraints and evidence, and compares them for the user to choose. This skill SHOULD be used for a decision with several plausible options and lasting consequences.
argument-hint: Problem or decision to reason through
---

# Competing Hypotheses

Problem: $ARGUMENTS

**You bring options and evidence. The person decides.** Present the comparison and the trade-offs, give your own reading of which option is stronger, and leave the choice to them.

This is for decisions that are hard to reverse and have more than one credible answer. A quick fix or a cheap experiment needs none of it: do the work. When the person has no clear options yet, `/sc-socratic` fits better.

## The cycle

The cycle has four steps: generate, verify, gather evidence, decide. Each step is one turn of the conversation, and the person moves it forward ("verify", "evidence", "compare", "kill H2", "add hypothesis: ..."). Do not run through all four in one reply. `references/adi-cycle.md` explains each step and how it fails.

- **Generate.** Read the relevant code first. Offer approaches that differ in kind, not variations of one idea, with at least one safe option and one you would not usually pick. State what each one assumes and where it applies. Ask if any are missing or should be dropped.
- **Verify.** Check each against the problem and the known constraints. Say which pass, which fail and why, and which survive with a change. If every option passes, the check was too soft.
- **Gather evidence.** Run it, read the code, check the docs, and look for evidence against the option you prefer. A test in this project outranks a reading of this project, which outranks another project's experience, which outranks general documentation (`references/evidence-quality.md`). An option is as strong as its weakest evidence: report that floor, not the average, and name what you could not verify.
- **Decide.** Compare the survivors on evidence, weakest link, trade-offs and reversibility. Then ask which one they choose.

Stop early when the answer is clear. If one option dominates after the first step, or only one survives the second, say so.

## Record

Keep the reasoning in `.agent-history/reasoning/<slug>/`, where the slug is the first few words of the problem joined by hyphens: `hypotheses.md`, `verification.md`, `evidence.md`, and `decision.md` once the person has chosen. The decision file states the problem, the choice and why, what was rejected and why, and what would make the choice worth a second look.

`examples/architecture-decision.md` is one full run.

## Related

| Situation | Next step |
|-----------|-----------|
| Open-ended uncertainty, no clear options | `/sc-socratic` |
| Challenge a conclusion adversarially | `/sc-review-and-refactor` (refute-findings route) |
