# Behavioral fixtures

A fixture is a black-box recording of the original: an input, the output it produced, and how to
replay it. Fixtures are how a reimplementation or a port is checked against the original.
`sc-clean-room` and `sc-dirty-room` both use these rules.

## Capturing

- Cover each public interface element, each documented error condition, the boundary cases,
  and, for a stateful artifact, the key state transitions. Scale the number with the artifact.
- Capture can be passive (from documentation and the original's tests) or active (running the
  original). Running the original executes someone else's code on this machine: ask the person
  before the first run.
- Redact credentials, tokens, and personal data before a fixture is written to disk.
- Put the pinned source version in the header of the fixtures file.

Each fixture records:

- **Replay**: the command, function call, or request that reproduces it.
- **Input** and **Output**.
- **Match level**: `behavioral` (semantic equivalence: the same type, status, error class, and
  structure; wording and formatting may differ) or `exact` (compared literally). Behavioral is
  the default. Exact is for machine-stable contracts such as wire protocols, status codes, and
  serialization formats; say why a fixture is exact.
- **Category**: happy path, edge case, or error.

## Replaying

Replay every fixture against the new implementation with its recorded replay method. Each
result is one of:

- **Pass**.
- **Fail**: the behavior differs.
- **Drift**: semantically equivalent but expressed differently. The person decides whether
  each drift is acceptable; record the decision.

The work is not finished while a fixture fails.
