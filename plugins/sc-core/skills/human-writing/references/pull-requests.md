# Context: Pull request bodies

Write for a reviewer who reads the body in two minutes. Give that reviewer:

1. What the change does
2. Why it's needed
3. Trade-offs, follow-ups, or risks that are not clear from the diff

## Rules for the body

Open with what changed and why it matters, in one or two sentences.

- Skip *This PR does X*. Just state X.
- Subjects: keep them even in short sentences. The reviewer is scanning for actors.
- Multi-part changes: bullet lists. A change the reviewer must judge gets its own bullet; small mechanical changes share one.
- Testing: outcomes, three to five bullets. No tables or exact commands unless one is the point of the PR.
- Investigation detail, test transcripts, and tool versions: a comment or a link. They slow the reviewer down.
- Issues and prior discussion: link them. Do not restate the work item.
- Changes that may be easy to miss in the diff: name them. Config changes, data migrations, new dependencies, feature flags.
- One-off steps for the author's machine, or for a migration from an earlier setup: here. They stay out of READMEs and other persisted documents.
- After each round of edits: reread the whole body and cut what the reviewer no longer needs. Each round tends to add facts without removing any.
- Do not repeat a fact with a broader claim about its effect.
  - Bad: "Adds a `.ruby-version` to solve this dependency issue. Solves this class of problems for next time."
  - Good: "Adds a `.ruby-version` to pin the Ruby version for CI."

## Replies to review comments

When the comment asks for an obvious fix and the fix is made, reply in one line that points at the commit:

- "Agreed - fixed in <sha>"
- "I've changed <fix> - in <sha>"

Do not restate the comment or explain the fix, because the commit holds the detail. A comment that opens a discussion, such as a design question or a disagreement, is exempt; reply to it in full.
