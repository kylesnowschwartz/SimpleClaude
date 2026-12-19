# sc-skills

Skills, commands and rule files for Claude Code.

- **Thinking:** `sc-hypothesize` compares competing approaches for you to choose from, `sc-socratic` questions your assumptions, `sc-think-functional` applies functional design, and `hud-first` reframes AI features as perception support.
- **Tools:** `query-files` extracts fields from JSON, YAML and Markdown, `external-agents` runs the Codex or Gemini CLI for a second opinion, and `sc-gemini-imagegen` generates and edits images.
- **Instruction files:** `sc-claude-md-improver` audits CLAUDE.md and AGENTS.md.
- **Commands:** `/sc-install-rules` copies the bundled rule files into a rules directory, and `/sc-parallel-worktree-team` splits work across agents in git worktrees.

## Requirements

All optional:

- `GEMINI_API_KEY` or `GOOGLE_API_KEY` for `sc-gemini-imagegen`
- `jq`, `yq` and `mq` for `query-files`
- The Codex or Gemini CLI for `external-agents`
