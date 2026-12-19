---
name: sc-clean-room
description: >
  Clean-room reimplementation of a repository, library, API, protocol, or other software artifact.
  This skill SHOULD be used when the user wants a functionally equivalent implementation that does not
  copy the original's internal design or expression. To port with the source in view, use sc-dirty-room.
argument-hint: "[target: repo URL, local path, or artifact name] [optional: scope or focus]"
---

# Clean-Room Design

Reimplement a software artifact without copying its internals. One agent examines the original
and writes down what it does. A different agent, which has not seen the original, builds from
that description alone. Compaq cloned the IBM PC BIOS this way in 1982: copyright protects
expression, not ideas, and a functional specification describes ideas.

Request: $ARGUMENTS

## The wall

The value of the result depends on these rules. The rest of this file is guidance.

- **The implementer sees only the specification** and the person's implementation preferences.
  The original artifact, the discovery notes, and the fixtures do not enter its context. Run
  discovery and implementation as separate agents with no shared context, and pass the
  implementer the path of the specification file.
- **A failed fixture goes back through the specification.** When verification finds a
  difference, add the missing behavior to the specification and have the implementer build from
  the revised specification. Fixtures, discovery notes, and the original stay on the discovery
  side, including during repairs.
- **The specification describes behavior, not mechanism.** "Returns the elements sorted", not
  "uses quicksort with a median-of-three pivot". It leaves out the original's internal data
  structures, private helpers, optimizations, names, comments, and code organization.
- **The person approves the specification before implementation starts.** That approval is the
  handoff across the wall. Ask them whether anything in it describes how the original works
  and not what it does.
- **An ambiguous specification is settled by the person**, not by a search for an existing
  implementation. Resolve every open question from discovery, or mark it out of scope, before
  the handoff: the implementer cannot consult the original to fill a gap.
- **Verification runs outside the implementer.** The orchestrating session replays the fixtures.

Separate agents give isolation at the level of the process, not of the operating system. For
work where the legal independence matters, run the implementation in a separate Claude session:
the specification file is the only thing that session needs.

## Before discovery

- **Pin the version.** Record an immutable identifier of the original and put it in the header
  of every file this run writes: a commit SHA for a repository or a local git checkout, a
  checksum for a local path that is not a repository, the exact version for a package, and the
  document revision or access date for a protocol or API.
- **Agree the scope with the person**: which parts to reimplement, the target language and
  runtime, the qualities that matter (performance parity, API compatibility, a simpler
  interface), and what is out of scope.
- **Ask before running the original.** Capturing fixtures by executing it runs someone else's
  code on this machine.

## Files

A run keeps its files in `.agent-history/clean-room/<artifact-name>-<version-prefix>/`. If
`git check-ignore -q .agent-history/` fails, tell the person to add the ignore rule. If the
directory exists, ask whether to resume or start again.

- `discovery.md`: what the original does. Its public interface, behavioral contracts (inputs to
  outputs, side effects, edge cases, errors), integration surface, non-functional
  characteristics, and open questions. Discovery side only.
- `fixtures.md`: recordings of the original's behavior, by the rules in
  `${CLAUDE_SKILL_DIR}/references/fixtures.md`. Discovery side only.
- `specification.md`: the only file that crosses the wall. The interface with types; for each
  behavior its preconditions, postconditions, edge cases, and errors; state and side effects
  for a stateful artifact; configuration; what "compatible" means; what is out of scope. Every
  behavior a fixture captures has a requirement here.
- `verification.md`: each specification requirement with its evidence, each fixture's replay
  result, the person's decision on each drift, and the behaviors that could not be verified.

## Finishing

The reimplementation is done when every specification requirement has evidence and no fixture
fails. Report what was reimplemented, the pinned version, where the files are, and the known
gaps.
