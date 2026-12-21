---
name: sc-dirty-room
description: >
  Ports a repository, library, API, protocol, or other software artifact to a different language, runtime,
  or platform, with the original source in view. This skill SHOULD be used when the user wants to port,
  translate, or "rewrite in" another language and keep the original's algorithms and techniques.
  When copyright independence matters, use sc-clean-room.
argument-hint: "[target: repo URL, local path, or artifact name] [optional: target language or scope]"
---

# Dirty-Room Design

Port a software artifact to another language or platform while reading its internals. This is
the opposite of `sc-clean-room`: there is no wall. The porter reads the original source,
because the constraints are technical, not legal, and the goal is a faithful port.

Request: $ARGUMENTS

## What the person decides

- **Rights.** Confirm that the person may study the original and produce a port of it. If that
  is unclear, use `sc-clean-room`.
- **Scope and languages.** The source and target languages and runtimes, which parts to port,
  what is out of scope, and how closely to follow the source's structure, from a literal port
  to an idiomatic re-expression. If the target language is the same as the source, ask whether
  a port is the right tool.
- **Running the original.** Ask before executing it to capture fixtures.
- **The translation brief**, before porting starts. See below.
- **Each drift** found when the fixtures are replayed.

## Pin the source

Put the original on disk and record an immutable identifier for it: a commit SHA for a
repository or a local git checkout, a checksum for a local path that is not a repository, the
exact version for a package, and the document revision or fetch date for a protocol or API.
Write the identifier, the original argument, and the source path to `provenance.json`, and put
the identifier in the header of every file the run writes.

## Files

A run keeps its files in `.agent-history/dirty-room/<artifact>-<source-lang>-to-<target-lang>/`.
If `git check-ignore -q .agent-history/` fails, tell the person to add the ignore rule. If the
directory exists, ask whether to resume or start again.

- `discovery.md`: the public interface, behavioral contracts, integration surface, and
  non-functional characteristics, plus the internals worth noting.
- `fixtures.md`: recordings of the original's behavior, by the rules in
  `${CLAUDE_PLUGIN_ROOT}/skills/sc-clean-room/references/fixtures.md`.
- `specification.md`: what the port must do, stated as behavior and not mechanism, with the
  interface in the target language's types and the level of compatibility wanted (drop-in
  replacement, behaviorally equivalent, or idiomatic re-expression). A specification free of
  mechanism can later feed a clean-room run if licence concerns appear.
- `translation-brief.md`: how to carry the original across the language boundary.
- `verification.md`: the evidence for each requirement, each fixture's replay result, the
  drift decisions, and where the port departed from the brief.

## The translation brief

The brief is what this skill adds to an ordinary port. Mark each notable internal technique of
the original with one disposition:

- **Preserve**: carry it across with its behavior and, where it matters, its structure.
- **Adapt**: the idea is sound and the form must change.
- **Discard**: it is an idiom of the source language and does not cross over.

For each technique marked preserve or adapt, give the source pattern, the idiomatic target
pattern, and what is gained or lost. Cover the places where the two languages differ in model:

- Concurrency, for example promises to goroutines and channels.
- Error handling, for example exceptions to result types.
- The type system, for example structural to nominal typing, and differences in generics.
- Memory and lifetimes, for example garbage collection to ownership.
- Standard-library calls and their target equivalents.
- Idioms of the source that would read as foreign in the target, with a local equivalent.

## Porting

The specification is the authority on behavior. The brief is the recommended way to get there:
the porter follows it unless the target language's idiom argues strongly against it, and
reports each departure with its reason. The original source settles what the specification
leaves open; when the porter consults it for that, the specification is updated to match.
Idiomatic target code is preferred to a transcription.

## Verifying

Replay every fixture against the port. A failed fixture is repaired by reading the source,
which is allowed here, and by correcting the specification or the brief where they were wrong.
Drift is common in a port, because the target language renders the same idea differently; the
person decides each case. Also read the port once for places that still read as the source
language, and report them.

The port is done when every specification requirement has evidence and no fixture fails.
Report what was ported, the pinned version, where the files are, the departures from the
brief, and the known gaps.
