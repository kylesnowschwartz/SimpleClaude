---
name: sc-context-wizard
description: Builds a context packet that states a task's goal, limits, and definition of done before an agent starts
argument-hint: "[optional: title or short description of the work]"
---

# Context Packet

A context packet makes a task's implicit requirements explicit before coding starts. The idea
comes from [Where Good Ideas Come From (for Coding Agents)](https://sunilpai.dev/posts/seven-ways/):
agents make code cheap, and they do not make judgement cheap.

Work: $ARGUMENTS

## Fields

The person knows the first group better than an agent can discover it. Ask them, with
`AskUserQuestion` where a choice helps, and skip a field that the work plainly does not need.

- **Goal**: one sentence that names the outcome, not the mechanism.
- **Non-goals**: what is out of scope on purpose.
- **Constraints**: budgets, safety properties, and actions that are not allowed.
- **Authority order**: which source wins when sources disagree. A common order is tests, then
  documentation, then code comments, then the implementation.
- **Oracle**: the tests, benchmarks, or checks that define done.
- **Examples**: two or three inputs with their expected outputs, including a failure case.
- **Risk and rollout**: what could go wrong, the mitigation, how it deploys, and how it rolls back.

The second group can come from the codebase. Offer to find these, or take them from the person.

- **Repo anchors**: three to ten files that define the truth for this work, such as domain
  models, entry points, and configuration, each with a line on why.
- **Prior art**: existing patterns to reuse, with file paths.

## Output

Write the packet to `.agent-history/context-packet-<branch-or-YYYYMMDD>.md`, one heading per
field, and tell the person its path. A later session uses it by reference, for example
`Implement the plan in @.agent-history/context-packet-<name>.md`. Update the packet when a
constraint changes.
