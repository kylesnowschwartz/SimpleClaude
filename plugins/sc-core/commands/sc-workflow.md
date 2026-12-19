---
name: sc-workflow
description: Guided feature development that stops for your decisions before design and before code
argument-hint: [ Feature description ]
---

Build this feature with me: $ARGUMENTS

The person makes the decisions at these four points. Stop at each one and wait for the answer.

1. **Before design.** After reading the relevant code, ask about everything the request leaves open: edge cases, error handling, integration points, scope, and compatibility. If the answer is "whatever you think is best", give a recommendation and get a yes.
2. **Choice of approach.** Where more than one design is reasonable, present the options with their trade-offs and a recommendation, and ask which to build.
3. **Before the first edit.** Get approval of the chosen approach before changing any file.
4. **After review.** When the feature is built and reviewed, present the findings and ask which to fix now, which to leave, and which to drop.

Finish with what was built, the decisions made, and the files changed.

If no feature is given above, ask what to build.
