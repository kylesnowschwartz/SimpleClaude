---
name: sc-adversarial-hunt
description: Finds issues in code, a plan, a document, or a config with a finder, an independent skeptic, and an arbiter
argument-hint: "[target] [optional: focus, such as 'security', 'architecture', 'accuracy']"
---

# Adversarial Hunt

Find the real issues in a target by setting three independent readers against each other. The
target can be code, a plan, documentation, configuration, a piece of reasoning, or any other
artifact.

Request: $ARGUMENTS

## Target

- Empty or `staged`: the uncommitted changes (`git diff HEAD`).
- `branch`: the current branch against the default branch.
- `pr <number>`: that pull request's diff (`gh pr diff <number>`).
- A path: that file or directory.

Anything after the target is a focus for the hunt.

## The three readers

Read the target yourself first, well enough to give the finder angles that name real parts of
it. "The retry loop in `auth.rb` does not catch a timeout" is an angle; "check error handling"
is not.

1. **Finder.** An agent that reports everything that might be an issue, each with a location,
   the condition that triggers it, the consequence, and evidence quoted from the target. It
   errs toward reporting.
2. **Skeptic.** A fresh agent that gets the finder's claims and locations without the finder's
   reasoning, reads the target itself, and tries to disprove each claim with its own evidence.
   A claim it cannot disprove stands. The skeptic needs the finder's finished report, so it
   starts after the finder ends.
3. **Arbiter.** A third fresh agent that gets both reports, reads the target itself, and rules
   on every claim: confirmed, rejected, or confirmed at a different severity, with its reason.

Each reader works from the target, not from another reader's description of it. A finding
with no evidence from the target is not confirmed.

For claims a check can settle, such as a failing test or a grep of every call site, the
skeptic uses the method in
`${CLAUDE_PLUGIN_ROOT}/skills/sc-review-and-refactor/references/refute-findings.md`. That
reference checks claims that already exist. This command also produces the claims, and works
on targets that are not code.

## Report

List the confirmed findings by severity, each with its location, trigger, consequence, and the
arbiter's reason. List the rejected findings in one line each. Say what was not examined.
