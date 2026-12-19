---
name: sc-review
description: Review code for quality, security, performance, or architecture
argument-hint: Describe what to review (code quality, security, performance, architecture)
---

Review this: $ARGUMENTS

With no target given, review the uncommitted changes in the working tree. Report each finding with its file and line and the evidence for it. This is a review, so change no files unless the request asks for fixes.

Claude Code's own commands cover the common cases: `/code-review` for a diff, a branch, or a pull request, `/security-review` for security, and `/simplify` for cleanups.
