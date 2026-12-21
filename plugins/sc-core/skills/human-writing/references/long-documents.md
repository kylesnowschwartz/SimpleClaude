# Context: Long documents

A long document gets a telegraphic pass in a fresh context, because the rules of this skill pull a draft toward full sentences.

- Long = more than about a screen: proposal, discovery doc, spec, design doc, runbook, skill file.
- Also: any rewrite of existing prose into a document.
- Short sections and all messages: no pass.

## Steps

1. Get the full text. Rewrite: the user's existing document, unchanged. Draft from notes: write the draft first, per SKILL.md and the docs reference.
2. Spawn one fresh subagent (Agent or Task tool, general-purpose). Its whole prompt: the instruction below, a `---` line, the full text. Nothing else: no skill rules, no project summary, no file paths.

   ```text
   Re-write this document in a telegraphic style for fast and easy reading.
   ```

3. The subagent's reply = the draft, delivered as it is apart from the repairs in steps 4 to 6. Strip any line of chatter around it. No other rewriting, and no expanding back into sentences.
4. Opening sentence: leave as the pass wrote it, unless it is unreadable.
5. Reread against the source, as SKILL.md describes. Restore only a fact that is missing, in the body's clipped style.
6. Lint. Fix errors and warnings only: stock phrases, dashes, corporate markers. Keep staccato and fragment alerts in the passed body. The staccato, verbless-sentence, and dropped-subject bans of SKILL.md do not apply to that body.
7. Persisted document: cold-reader review, as the docs reference describes.

No subagent tool in the session: apply the same one-line instruction to the text directly.
