---
name: sc-claude-md-improver
description: Audits instruction files (CLAUDE.md, AGENTS.md, .claude.local.md, rules and skills) and proposes cuts and additions. This skill SHOULD be used when the user asks to audit, tighten or update one, or asks if it is stale, too long, or written for an older model.
---

# Instruction File Improver

Audit instruction files, mainly CLAUDE.md and AGENTS.md, and edit them once the person approves. Removal matters as much as addition: a model's accuracy falls as its input grows, and a line that does not help still costs attention each turn. For each line, ask if the file would work as well, or better, without it.

**This skill writes to instruction files, and only after approval.** Show the audit and the proposed diffs first, then wait. If the person rejects the diffs, say so in one line and stop: do not propose them again in softer words. If they accept some, apply those and leave the rest.

## Find the files, and the symlinks

```bash
find . \( -name "CLAUDE.md" -o -name ".claude.md" -o -name ".claude.local.md" \
  -o -name "AGENTS.md" -o -name ".agents.md" \) 2>/dev/null | head -50
find . \( -name "CLAUDE.md" -o -name "AGENTS.md" \) -exec ls -la {} \; 2>/dev/null
```

CLAUDE.md and AGENTS.md are often one file behind a symlink, because other coding tools read AGENTS.md. Check before you edit. Edit the link's target, and report the pair once. When both exist as separate files, their content drifts apart: say so.

A CLAUDE.md in a subdirectory loads when Claude works in that path, `.claude.local.md` is personal and not shared, and `~/.claude/CLAUDE.md` applies to every project. With several files, ask which to audit. With none, say so and offer to start one from `references/templates.md`.

## What to look for

`references/quality-criteria.md` has the full rubric. In short:

| Criterion | Check |
|-----------|-------|
| Attention | Could the line be cut without harm? |
| Pointers | Is a long document named by path, and not pulled in whole with `@file`? |
| Tool overlap | Does a linter, type-checker or test already enforce the rule? |
| Commands | Are the build, test and deploy commands present, with exact flags? |
| Non-obvious patterns | Are the gotchas and ordering dependencies written down? |
| Universality | Does the rule apply across the codebase, or to one past task? |
| Currency | Do the commands and paths still work? |
| Fit to current models | See below. |

Two kinds of content lower the score: a description of the project that the model can read from the code, and generated text that nobody curated.

### Instructions written for older models

Current models follow instructions closely, so text that once corrected a weak model now over-steers a strong one. Look for these and propose a change for each:

- **Cautions that have gone stale.** A warning added after one incident, or copied from session to session, that no longer matches how the project works. Cautions build up; ask of each one what it still prevents.
- **"Never" rules that mean "ask first".** A model treats "never" as absolute. "Never delete files" stops legitimate cleanup; "ask before deleting files" says what was meant.
- **Orders to delegate.** "Always use a subagent for X" spends tokens on work the model can do in a few tool calls. Leave the choice to the model unless the delegation protects something specific, such as a reviewer that must not see the author's reasoning.
- **Orders to verify or think.** "Double-check your work" and "think step by step" cause extra passes on models that already verify and reason. Effort level controls thinking; prompt text does not.
- **Step lists as method.** A numbered procedure for work the model can plan itself. Keep the steps that are facts about the project (the order a migration must run in) and cut the ones that are generic method.
- **Emphasis.** Capitals and "CRITICAL" on ordinary rules. State the rule and its reason plainly.

**A real safety prohibition stays.** A rule that guards production data, secrets, or an action that cannot be undone keeps its force and its wording. When you cannot tell which kind a rule is, ask the person; do not soften it on a guess.

## What to propose

Removals, in the order they usually pay off: rules a tool already enforces, instructions for one past task, descriptions the code already gives, long branching edge-case lists, and the older-model text above.

Additions, kept few: commands and workflows found during the audit, gotchas found in the code, package relationships that imports do not show, configuration quirks, and pointers to deeper docs. `references/update-guidelines.md` has examples of what to add and what to leave out.

Show each change as a diff with the file, whether it is a symlink, and one line of reason. After approval, apply the accepted diffs and report one line per file, such as `./CLAUDE.md: 3 cuts, 1 addition`.

## Length

No study has settled a line limit, and the limits that circulate are folklore. The direction is established: shorter is better, and the middle of a long file gets the least attention. Past about 200 lines in a root file, each section should defend its place. In a monorepo, move package guidance into that package's own CLAUDE.md. A line added in passing during a session is a draft until someone reviews it.
