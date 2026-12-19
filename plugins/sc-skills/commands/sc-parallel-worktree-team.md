---
name: sc-parallel-worktree-team
description: Split work into streams that agents build at the same time, each in its own git worktree
argument-hint: "[description of work to parallelize]"
---

# Parallel Worktree Team

Work to split: $ARGUMENTS

Split the work into streams, give each stream to an agent in its own git worktree, and merge the streams back. How you explore, how many streams you make, and which agents you use are your call. The contract below is what keeps parallel streams from breaking each other.

## The split, which the person approves

Plan the split in plan mode and show it before any worktree exists. For each stream, state its name, the files it changes, the files it creates, the streams that must merge before it, and the command that verifies it.

- **Each file belongs to one stream.** Two streams may share a file only when one of them only appends to it (a new export, a new test case, a new registry entry) and the other leaves that region alone.
- **A shared interface is settled first.** When two streams would change the same type, constant or public export, move that surface into its own stream that merges before both. Otherwise make one stream wait for the other, or join the two streams.
- **A stream waits for what it builds on.** Stream B merges after stream A when B imports types that A defines, reads files that A writes, or compiles against symbols that A exports. A dependency that only B's tests have does not force an order, provided B's fixtures are its own.

## One worktree for each stream

```bash
git worktree add .worktrees/<stream> "$(git branch --show-current)" -b <stream-branch>
```

- Give each agent the absolute path of its worktree, and have it confirm the path with `git rev-parse --show-toplevel` before it edits.
- Do not also pass `isolation: "worktree"` to the Agent tool. That option makes a second worktree on a branch this command does not track, and the agent's commits land there, not on the stream's branch.
- A worktree has no installed packages. Link what the project needs, such as `node_modules`, from the main checkout.
- Agents commit their own work, staging the files they changed by name. You make only the merge commits.
- An agent's `.output` file is its whole transcript. Use the completion notice, not that file.

Agent Teams (experimental; the session needs `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1`) adds a shared task list and a tmux pane for each agent. Background agents work without it.

## Merging

- Merge in dependency order: streams that wait for nothing go first.
- Run each stream's verify command in its worktree before you merge it, and the whole suite after the last merge. A stream that fails is fixed in its worktree or planned again. It is not merged.
- When the suite passes, remove the worktrees with `git worktree remove` and delete the merged branches with `git branch -d`. Both commands refuse when work would be lost; read the refusal before you force anything.
