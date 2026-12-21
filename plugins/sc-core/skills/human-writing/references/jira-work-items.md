# Context: Jira work items

A work item says what outcome the work must reach. The person who picks it up plans how. Write for a teammate who wasn't in the conversation that produced the work item, not for an agent that will carry it out.

Use these sections, and leave out any that would be empty:

- **Why:** who is affected and what's missing today.
- **Outcome:** what is true when the work is done, in one or two sentences.
- **What we already know:** facts that change how the work is done, each with a link to its evidence. Findings that don't change the work: leave out, and link the full evidence.
- **Open questions:** what nobody knows yet, as questions. No prescribed way to answer them.
- **Done when:** behaviour someone can observe, such as what a user sees or what arrives where. No internal test names or file changes.
- **Depends on:** other work items or decisions that change this one, and what each decides.
- **Links:** the repository, the PR, or the document. GitHub files on the default branch, or the PR itself. Never a branch path that disappears after merge, and never a file on your own machine.

## Limits

Leave the plan to the person who picks up the work.

- No steps, task breakdowns, file-by-file changes, PR order, or test sizes. A work item that plans the work for a senior engineer reads as distrust, and the plan is usually wrong once they look at the code.
- Names: every work item by its title first and its ID second, inside the link text: `[Fix Duplicate Cards (PROJ-5412)](url)`.
- Scope: never change it while rewriting. If the scope looks wrong, say so and ask before you change it.
- Length: about 300 words. A longer work item is usually carrying a plan or a findings report.
