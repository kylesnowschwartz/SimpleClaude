---
name: cold-reader
description: "A document is done when a reader with no project context can understand it; this skill runs that check as a Vale lint, an STE lint for procedures, a context-free reviewer pass, and a scorecard. Use when reviewing, finalizing, or being asked to critique a persisted project document: a spec, blueprint, RFC, ADR, design or discovery document, research or solution document, proposal, planning doc, runbook, manual, install guide, skill file, README, or Jira work item. Also use when the user asks whether a document makes sense to someone new, or asks for a jargon or clarity check. Do NOT invoke while a draft is still being written; the human-writing skill invokes this skill once a persisted project document draft is complete. Do NOT use on Slack messages, emails, code review comments, commit messages, pull request descriptions, or any text that is not a persisted document."
---

# Cold Reader

A reader with no project context must be able to understand a finished document. This skill tests that with a lint, a reviewer who has no context, and a scorecard.

- Scope: comprehension only. For tone, word choice, and house style, use the human-writing skill with this one.
- Audience: the skill takes no audience argument. Audience knowledge applies in step 6, or in a second opinion after the cold read. It never reaches the reviewer.
- Length: a repair that explains a term makes the document longer. Step 7 sets the repair order.
- Rule changes: read [`references/extending-rules.md`](references/extending-rules.md) before you add or change a Vale rule.

## Stage 1: lint

1. **Run the lint.** Decide the document kind first.

   - Procedure: the sections are steps that a reader performs. Examples: skill file, runbook, manual, install guide.
   - Argument: discovery document, RFC, ADR, findings report, proposal.

   For an argument, and for any other document that is not a procedure:

   ```bash
   vale --config="${CLAUDE_SKILL_DIR}/assets/.vale.ini" --output=JSON "<document.md>"
   ```

   For a procedure, run this command in its place. It runs the same ColdRead rules and adds the ASD-STE100 rules (<https://www.asd-ste100.org/>):

   ```bash
   vale --config="${CLAUDE_SKILL_DIR}/assets/ste.vale.ini" --output=JSON "<document.md>"
   ```

   - `${CLAUDE_SKILL_DIR}` unset: resolve `assets/` relative to the directory of this SKILL.md.
   - Not Markdown (`.txt`, `.rst`, `.adoc`, pasted text): copy the text to a temporary `.md` file and lint the copy. Vale prints `{}` for an extension that it skips, and `{}` looks like a clean result.
   - `vale` missing: stop. Tell the user to run `brew install vale` (<https://vale.sh/docs/install>). Do not use grep in its place.
   - Output: each alert has `Check` (the rule name), `Line`, `Span`, `Match`, `Message`, and `Severity`.
   - STE errors block: `STE.SentenceLength`, `STE.PassiveVoice`, `STE.PassiveVoiceAdverb`, `STE.PassiveVoiceHyphenated`.
   - STE warnings are advisory: `STE.NonApprovedWords`, `STE.NonApprovedWordsRephrase`, `STE.PhrasalVerbs`, `STE.Contractions`, `STE.IngForms`, `STE.VerbForms`.

2. **Triage every alert.** Waive an alert in these cases:

   - Literal technical sense: an HTTP request payload, a physical envelope, "the appropriate values" where the same sentence names the values.
   - Preserved text: a verbatim quotation, code that Vale did not skip, text that the document must keep exactly.
   - Form that a platform requires: "Fixes #123" in a pull request body.
   - History or evidence is the subject: a migration guide, or a discovery document that reports its own tests.
   - Real vocabulary shaped like an identifier, such as a product code: add it to the `exceptions` list in `assets/styles/ColdRead/BareTicketId.yml`.

   State a reason for every waiver. "The phrasing sounds fine" is not a reason, because the reviewer in stage 2 often does not report these defects. A warning expects this judgment, and a suggestion is only a pointer.

3. **Fix, then re-run.**

   - Your own document: fix or waive every ColdRead alert and every STE error. Run the lint again after each fix. Fix an STE warning where the fix keeps the meaning, and leave the others.
   - Someone else's document: change nothing. Keep the alerts for the report.

## Stage 2: cold read and report

4. **Send the document to a cold reviewer.** Spawn one fresh subagent. In Claude Code, use the Agent tool with a general-purpose agent. Its whole prompt has three parts:

   - [`references/reviewer-brief.md`](references/reviewer-brief.md) from the horizontal rule down, verbatim. The lines above the rule are notes to you.
   - A separator line.
   - The complete document text.

   Send nothing else, because extra context breaks the test: no file path, no project summary, no audience, no vocabulary file.

5. **Count the reviewer's output.** The reviewer returns a restatement of each section and a defect table. Count everything yourself, and do not ask the reviewer for a number.

   - Defects: one for each table row.
   - Also a defect: an unrestatable section, and a restatement that needs an assumption that the document does not state.
   - Section total: count the headings of the document. Do not count the reviewer's entries, or a `#` line inside a fenced code block.
   - Outcome: give each heading one of three outcomes: restated cleanly, restated with assumptions, or unrestatable.
   - Source of the outcome: the reviewer's restatement entry. An "assuming:" marker means restated with assumptions. A defect row does not change the outcome.
   - One entry that covers several headings: each heading takes the outcome of that entry.
   - Several entries on one heading: the heading takes the worst outcome. Unrestatable is worse than assumptions, and assumptions are worse than clean. "UNRESTATABLE in part" is unrestatable.
   - Check: the three outcome counts add up to the section total.
   - Brief version: use one version of the brief for all passes on a document. Record it in the report.
   - "blocked my restatement: yes/no": evidence of reader impact. It does not set the category, and a row marked "no" can block.

6. **Triage with the taxonomy.** Classify each defect with [`references/defect-taxonomy.md`](references/defect-taxonomy.md).

   - Discard a finding in two cases only. The document defines the term before first use, or the term is standard for the stated audience.
   - Do not discard a finding because you know the term. You have context that the reader does not have.
   - Duplicates: when the lint and the reviewer report the same defect, keep one row. Use the location from the lint and the reasoning from the reviewer.

   Test each finding on a name. Replace the name with "the named system" and ask:

   > Can the stated audience still evaluate the claim, decision, comparison, or requested action?

   - Yes: the name is a label. Waive the finding if the audience vocabulary lists the name at a scope that covers the audience. [`references/audience-vocabulary.md`](references/audience-vocabulary.md) says where that vocabulary is. Record the waiver in step 8.
   - No: the reader must reason with the name, and no waiver applies. The document must say what kind of fact the system holds, or what it is responsible for. It must say this at or before the claim, and one clause is usually sufficient.
   - Run the test for each occurrence. A name can be a label in one paragraph and carry the argument in the next.
   - Example of "no": "The catalog service for item state, the ledger for licences". A document gives that phrase as proof against one source of truth. The reader cannot tell if the two systems hold the same kind of fact.

   Then split the defects that remain. Categories 1-5 block and categories 6-7 do not. The taxonomy says when reader impact changes that default. Write the scorecard:

   ```text
   Sections: 12 (headings in the document)
   Restated cleanly: 7
   Restated with assumptions: 4
   Unrestatable: 1
   Words: 3,140 (3,090 at the previous pass)
   Defects: 35 surviving triage - 28 blocking, 7 non-blocking
     new this pass: 6 - 2 blocking
     fixed since the previous pass: 9
     newly waived with a reason: 3
     repeated rows mapped to a standing waiver: 7
     waivers refused as inferential dependencies: 2
   Open blocking defects after disposition: 18
   STE alerts: SentenceLength 4, PassiveVoice 2 (blocking); VerbForms 3, NonApprovedWords 1 (advisory)
   ```

   - Open blocking defects: blocking, minus newly waived, minus mapped to a standing waiver (28 - 3 - 7 = 18). Each of these counts is a count of blocking defect rows. A refused waiver stays open.
   - Sub-counts: compare each defect row with the table of the previous pass. Mark it new, fixed, waived, mapped, or still open. Do not compare totals only.
   - First pass: every defect is new, and "fixed" is 0.
   - STE row: for a procedure only, from the stage-1 JSON. Count the alerts of each `STE.` check, including a check that the example does not show. Count `STE.PassiveVoiceAdverb` and `STE.PassiveVoiceHyphenated` as PassiveVoice. Count `STE.NonApprovedWordsRephrase` as NonApprovedWords.
   - No rating: do not weight the lines, average them, or make one score from them.
   - Small changes mean nothing: two reviewers agree on the serious defects and not on the count. Blocking from 20 to 3 is a result. From 20 to 17 is not.
   - Progress shows in the restatement lines. The defect total can stay flat while the document improves, because a repair can reveal a smaller defect.
   - Words: watch the count, and do not make a low count the goal. A document that needs a definition gets one.

7. **Fix or report.**

   This repair order applies to a repair and to a suggested fix. Use the first option that leaves the reader what they need:

   1. Delete the material.
   2. Fold it into text that the document already has.
   3. Reword it plainly.
   4. Explain it. Do this only when the reader needs the fact. The reviewer does not report a document that is too long.

   Your own document:

   - After the repairs, run the stage-1 lint again. Fix or waive each ColdRead alert and each STE error before you spawn a reviewer.
   - Then repeat steps 4 to 6 with a new fresh reviewer.
   - Close each blocking defect in one of two ways: fix it, or waive it with a reason. A waiver stays in force for all later passes on the document.
   - Recurring finding: waive it one time, in the waiver table of step 8. Map each later phrasing of it to that waiver.
   - Done when: a pass raises no open blocking defect. "Open" means raised and not fixed or waived, including a defect that an earlier pass raised.
   - Do not wait for a pass with no findings. Each reviewer sets a different limit for basic vocabulary, so that pass can never come.
   - Called by the human-writing skill: after one pass, ask the user before you spawn another reviewer.

   Someone else's document:

   - Report the triaged defects with suggested fixes, and the stage-1 alerts that you did not waive, by severity.
   - Do not rewrite the document.

8. **Write the report to a file.** Write it for both kinds of run.

   - Location: `.agent-history/<YYYY-MM-DD>-cold-read-<document-slug>.md` under the root of the project that holds the document. Create the directory if it is missing.
   - Other location: if the project or the user names a different place for agent notes, use that place.
   - Version control: the report stays out of it. If the project does not ignore the location, tell the user to add an ignore rule.
   - Contents: the provenance block, the scorecard, the stage-1 alerts, the restatement, and the triaged defect table. Each alert has its triage decision and reason.
   - Several passes: record the last pass in full, and the scorecard of each pass.

   Start the file with the provenance block:

   ```text
   Document: path/to/reviewed-document.md
   Skill version: <version>
   Brief version: <version>
   Vocabulary version: <version>
   ```

   - Skill version: `version` in `.claude-plugin/plugin.json` of the plugin that holds this skill. Write "unknown" if that file is missing.
   - Brief version and Vocabulary version: the first lines of the two reference files.

   Keep the waivers in one table. Give each waiver a short identifier, and keep that identifier in all later passes:

   ```text
   ID  class                  scope        vocab  first raised
   W1  audience vocabulary    engineering  v1     pass 1
       "Billing service", "CRM" as bare names in the inventory section.
       Listed vocabulary for this document's audience, used as labels only.
   W2  methodology apparatus  -            -      pass 1
       The complexity-scoring table the house discovery template requires.
   ```

   - Fields: the class, the pass that first raised it, the quoted material, and the reason. A vocabulary waiver also has the audience scope and the vocabulary version.
   - Map a finding to a waiver by its substance. Reviewers change the wording, and these two rows are one finding:
     - "ten system names carry the argument undescribed"
     - "eight-plus system names carry load with no explanation"
   - Two findings about different sentences stay two findings. The quoted material shows which sentence a waiver covers.
   - A waiver that the test in step 6 refuses is not a waiver.
   - A later pass can show a waived name in a claim that the reader must reason with. That occurrence is an open blocking defect.
