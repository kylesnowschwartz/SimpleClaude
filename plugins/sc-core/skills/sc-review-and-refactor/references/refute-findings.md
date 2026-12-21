# Refute findings and claims

Use when: you must decide whether a finding, a whole review, or a "done" or "fixed" claim is real,
whoever produced it (another agent, a human, a tool, an earlier session, or you).

The method is independent refutation: a fresh agent gets the claim and the code, not the reasoning,
and tries to disprove it with a check it can run.

Scale the check to the claim. A claim that one command settles (a test, a reproduction, a grep of every call
site) is settled by running it in this session; the output is the outside signal. A fresh agent is for a claim
that needs judgement, for a claim you produced yourself, and for a claim that is costly to act on if wrong.
Several small claims about the same code can share one agent.

1. Write each claim as one sentence that a check can prove false.
   Examples: "handler X returns 500 when the body is empty", "all callers of Y were updated".
2. For a claim that goes to a fresh agent, give it the claim, the diff or the files, read access to the repo,
   and a shell. Leave out the original reviewer's reasoning, the PR description, your opinion, and other
   claims' verdicts.
3. The aim is to disprove the claim, with a check that runs where one exists: write and run a failing test,
   run the reproduction, grep every call site, or trace the code path. A verdict from reading alone says so.
4. A verdict names the evidence that would contradict it.
5. Accept one of three verdicts only:
   - CONFIRMED, with the command or test and its output.
   - REFUTED, with the counterexample.
   - UNVERIFIABLE, with the evidence that would settle it.
6. Treat "I checked and it looks fine" with no evidence attached as UNVERIFIABLE.
7. Keep only CONFIRMED findings. List REFUTED ones in one line each so the reader knows they were checked.

Different model family: models from one family share blind spots. For a code change that is large or risky,
a Codex review adds a second family's view when the `codex` CLI is installed (`command -v codex`). Treat its
output as more claims to refute.
Use the real base branch: `gh pr view --json baseRefName -q .baseRefName` for a PR,
otherwise the default branch (`gh repo view --json defaultBranchRef -q .defaultBranchRef.name`).

    codex review -c 'sandbox_mode="read-only"' -c 'approval_policy="never"' --base <base> </dev/null     # committed branch changes
    codex review -c 'sandbox_mode="read-only"' -c 'approval_policy="never"' --uncommitted </dev/null     # working tree changes

Run Codex directly, or through a Codex delegation tool if you have one. Say in the report whether a Codex
review ran. Mark each finding that Claude and Codex both report as agreed. Look harder at findings only one
of them reports, and at places where they disagree.

Stop / report: one line per claim with its verdict and evidence, CONFIRMED first, then UNVERIFIABLE, then REFUTED.

Source: Anthropic, Claude Code best practices, 2026 (fresh-context reviewer); arXiv:2604.19049 (Refute-or-Promote); arXiv:2310.01798 (self-correction without outside feedback does not help); arXiv:2404.13076 (self-preference); Hills, *AI* 7(1):33, 2025 ("Could you be wrong?").
