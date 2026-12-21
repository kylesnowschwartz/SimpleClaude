# sc-core

Commands, skills and agents for Claude Code.

- **Intent commands:** `/sc-explore`, `/sc-plan`, `/sc-work` and `/sc-review` state what you want and leave the method to Claude. `/sc-workflow` guides a feature and stops for your decision before design, at the choice of approach, before the first edit, and after review.
- **Review and refactoring:** `sc-review-and-refactor` routes the work to a named technique: safe refactoring, test-quality review, verifying findings and claims, root-cause analysis, or PR review threads. General diff review goes to the built-in `/code-review`.
- **Design from a reference:** `sc-clean-room` writes a specification that a second agent builds from without seeing the original, and `sc-dirty-room` builds with the original in view.
- **Thinking:** `sc-hypothesize` compares competing approaches for you to choose from, `sc-socratic` questions your assumptions, `sc-think-functional` applies functional design, and `hud-first` reframes AI features as perception support.
- **Writing:** `human-writing` drafts plain prose for Slack, email, PRs, issues, work items and documents, and `cold-reader` checks that a persisted document makes sense to a reader with no project context.
- **Tools:** `query-files` extracts fields from JSON, YAML and Markdown, and `sc-gemini-imagegen` generates and edits images.
- **Instruction files:** `sc-claude-md-improver` audits CLAUDE.md and AGENTS.md.
- **Other commands:** `/sc-context-wizard` writes down a task's goal, limits and definition of done before an agent starts, and `/sc-answer` asks the questions from Claude's last message again through the question dialog.
- **Research agents:** `sc-research-repo` reads a library's source with opensrc, and `sc-research-github` searches GitHub with `gh`.

## Requirements

All optional:

- [Vale](https://vale.sh) (`brew install vale`) for `human-writing` and `cold-reader`
- [`gh`](https://cli.github.com) for `sc-research-github` and the PR review threads
- [opensrc](https://github.com/vercel-labs/opensrc) for `sc-research-repo`
- `GEMINI_API_KEY` or `GOOGLE_API_KEY` for `sc-gemini-imagegen`
- `jq`, `yq` and `mq` for `query-files`
