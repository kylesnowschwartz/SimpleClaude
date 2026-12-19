---
name: sc-think-functional
description: Applies functional programming discipline (pure cores, effects at the edges, types that rule out bad states) to code design in any language. This skill SHOULD be used when the user says "think functional", asks where a side effect belongs, or plans module structure that agents will write and people will review.
---

# Think Functional

Functional discipline in any language, so that agents write the code well and people review it fast. A type signature gives an agent the input, the output and the effects in one line. A pure function is whole in one place, with no hidden state to look for. A reviewer can then trust the pure code and spend their attention on the edges and the wiring.

## The reframe

Ask "what is the pure transform, and where does the effect happen?" in place of "which object owns this behavior?". Each function is one of three kinds:

| Kind | What it does | Review |
|------|--------------|--------|
| **Pure transform** | Data in, data out | Check the types, skim the body |
| **Effect at the edge** | IO, network, DOM, persistence | Read every line |
| **Composition** | Wires the two together | This is the architecture: a person decides it |

## Principles

**Separate pure from impure.** Ask what computation remains when every side effect is deleted from a function. That is the pure core. The effects become a thin shell that calls it.

**Push effects outward.** Ask if the caller can do the effect in place of the callee. A function that reads `localStorage` needs a DOM to test. The same function with the preferences as an argument is pure, and the caller, which already has the context, does the read.

**Make illegal states unrepresentable.** Ask if the type system can prevent the bug, or if it depends on discipline at run time. Three encodings cover most cases:

- A branded type with a constructor that validates, so a raw string cannot reach an API that takes a `UserId`.
- `Result<T, E>`, so failure is in the return type and not in an exception.
- An exhaustive `switch` with a `never` default, so a new variant is a compile error.

**Enforce through structure, not convention.** Ask if the code stays correct when an agent ignores the instructions. A comment that says "no side effects here" depends on the reader. A lint rule that blocks effectful imports and globals in `*.pure.ts` files catches a violation in the editor, and a dependency-graph check in CI catches what lint missed. The `.pure.ts` suffix exists to give those rules a target. Lint and graph tools change their config format between major versions, so write the rule from the tool's current docs.

**Narrow the interface.** Ask what is the least a function needs to know. A function that takes the whole application state hides its real input. Extract a core that names what it uses, and leave the lookup in a short shell.

## In stores and handlers

A store action reads the state, computes the new state with pure functions, and makes one `set()` call. Persistence, logging and calls to other stores stay out of actions: they go in subscriptions or at the composition root, so actions test without mocks.

A handler takes its dependencies as an argument: `createHandler(deps)` returns the handler, and `deps` holds only what it needs. The composition root supplies the real ones, and a test supplies fakes.

Make purity visible in file names: `types.ts`, `foo.pure.ts`, `fooStore.ts`, `fooPersistence.ts`, `Foo.tsx`.

## How it goes wrong

- **Purity theater:** a `.pure.ts` file that mutates a closure. The name is not the enforcement; the lint rule is.
- **Effect sandwich:** pure, impure, pure in one function body. Split it in three and compose at the call site.
- **Too many narrow types:** fifteen small interfaces where three would do. Group by how they are used.
- **Redundant sum types:** `Option` inside `Either`, when `Left` already means absence.

## Where it does not fit

- Hot paths where mutation is measurably faster.
- Code whose whole purpose is effects, such as terminal emulation, canvas rendering or a WebSocket lifecycle. Wrap it cleanly.
- Prototypes, while the right abstraction is still unknown, and scripts that run once.
