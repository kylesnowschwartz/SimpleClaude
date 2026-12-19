---
name: external-agents
description: Runs the Codex or Gemini CLI for a second opinion from another model. This skill SHOULD be used when the user asks for an outside review, or says "ask codex" or "ask gemini".
---

# External AI CLIs: Codex and Gemini

Both CLIs change between releases. When a command fails on a flag, read `<tool> --help` before the next attempt. When an upgrade notice appears, tell the user; the upgrade is theirs to run.

## Codex

Codex signs in with `codex login` and takes its model from `~/.codex/config.toml`. Pass `-m <model>` only when the user names a model.

1. **Run the CLI from the main session's Bash.** A subagent cannot answer a Bash permission prompt, so its command is denied. `run_in_background: true` works for long runs.
2. **End each non-interactive call with `</dev/null` unless you pipe content in.** When stdin is not a terminal, `codex exec` reads it to end of file before it starts, so an inherited pipe that stays open hangs the run with no output. Content piped in on purpose is appended to the prompt as a `<stdin>` block.
3. **Write the final message with `-o <file>` and stderr with `2><file>`.** The `session id:` line that a follow-up needs is on stderr. A run that uses up its turns without a final summary writes no `-o` file, so check that the file exists.
4. **Give each read-only call `-c 'approval_policy="never"'`.** The sandbox alone does not block writes: when the user's config sets `approval_policy = "on-request"`, Codex can ask to run a command outside the sandbox, and an approved request writes files. With `never`, a write fails with "operation not permitted". `codex exec` and `codex exec resume` have no `-a` flag, so `-c` is the only way to set it.

```bash
# Analysis or a question
codex exec -s read-only -c 'approval_policy="never"' -o /tmp/codex-out.md "Is the token refresh in src/auth/ sound?" </dev/null 2>/tmp/codex-err.txt

# Git-aware review. `codex review` has no -s flag, so the sandbox goes in -c.
codex review -c 'sandbox_mode="read-only"' -c 'approval_policy="never"' --base main </dev/null

# Review with your own instructions: pipe the diff in
git diff main...HEAD | codex exec -s read-only -c 'approval_policy="never"' -o /tmp/codex-review.md "Review the diff in the stdin block for error handling" 2>/tmp/codex-review.err
```

`codex review` takes one of `--base`, `--uncommitted`, `--commit` or a prompt, and no two together. For a review with custom instructions, pipe the diff into `codex exec`, or save it to a file and name the file in the prompt.

Use `-s workspace-write` only when Codex must change files in the repository. Outside a git repository, add `--skip-git-repo-check`. `--json` writes JSONL events to stdout. Config values are TOML: `-c model_reasoning_effort="high"`.

### Follow-up questions

Resume by the session id, so Codex keeps the first run's context. Use the id, not `--last`, when several runs may be active.

```bash
SESSION_ID=$(sed -n 's/^session id: //p' /tmp/codex-err.txt)
codex exec resume -c 'sandbox_mode="read-only"' -c 'approval_policy="never"' -o /tmp/codex-followup.md "$SESSION_ID" "Expand on the second finding" </dev/null 2>/tmp/codex-followup.err
```

A resumed session does not inherit the first run's sandbox or model. It falls back to `~/.codex/config.toml`, which may allow writes and network access. `resume` has no `-s` flag, so pass `-c sandbox_mode=...`, pass the approval policy again, and pass `-m` again if the first run used it. The `sandbox:` line on stderr shows the sandbox the run used. `resume` has no `-C` flag: outside a git repository, run it from the first run's directory.

### When Codex misbehaves

- **No output, and it hangs:** stdin is open. Add `</dev/null`.
- **"Plan:" followed by "If you're happy with that approach":** Codex proposed a plan and did not run, because the prompt named nothing it could see. Pipe the content in, or name a file.
- **`unexpected argument '--full-auto'`:** current releases have no such flag. Use `-s read-only` or `-s workspace-write`.

### Companion script

The `codex-plugin-cc` plugin wraps `codex review` and returns JSON: a `verdict`, a `summary`, and `findings` with `severity`, `file`, `line_start`, `confidence` and `recommendation`. Prefer it when it is installed. It needs `node` and a signed-in Codex.

```bash
setopt NULL_GLOB 2>/dev/null  # zsh: a glob with no match is not an error
for f in ~/.claude/plugins/marketplaces/*/plugins/codex/scripts/codex-companion.mjs \
         ~/.claude/repos/*/plugins/codex/scripts/codex-companion.mjs; do
  [ -f "$f" ] && CODEX_COMPANION="$f" && break
done
node "$CODEX_COMPANION" adversarial-review -C "$PWD" --json --base main "Check auth handling"
node "$CODEX_COMPANION" adversarial-review -C "$PWD" --json --scope working-tree
```

## Gemini

```bash
gemini -m <model> -p "Critique the token refresh strategy" < /tmp/review-diff.txt
```

- **Name the model with `-m` in headless calls.** The user's `~/.gemini/settings.json` may route automatically, and the router can pick a fast model for a prompt it reads as simple. Model names change often: take one from the CLI's own model list or from the user.
- **Feed content with `< file`.** `cat file | gemini -p "..."` fails with "Cannot use both a positional prompt and the --prompt flag together."
- **Give Gemini the content; do not expect it to read files.** In `-p` mode the folder trust check fails, so its filesystem tools are unreliable ([gemini-cli#18776](https://github.com/google-gemini/gemini-cli/issues/18776)).
- **Check the key first** when the user signs in with an API key: `echo "GEMINI_API_KEY: ${GEMINI_API_KEY:+set}"`. A direnv `.envrc` in a child directory hides the parent's exports, so the key can be absent in one directory and present in another. If it is unset, tell the user and skip Gemini.
- **`429 MODEL_CAPACITY_EXHAUSTED`** is server capacity, not the user's quota. It affects preview models most; retry on a stable model.
