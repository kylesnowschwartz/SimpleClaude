---
name: human-writing
description: "Applies plain, literal prose and the user's personal voice to text another person will read. This skill should be loaded before showing a sample, sketch, or example of a message in the user's name, even mid-answer when no draft was requested; a 'You could say...' line counts. Also to plan or word what to say: 'what to include in a message', 'help me word', 'opening message', 'how should I say'. Also to draft, write, reply, reword, rewrite, or shorten such text, including 'telegraphic style'. Covers Slack, email, announcements, PR bodies, GitHub issues, Jira tickets, review comments, bug reports, agendas, Reddit posts, release notes, and project documents (READMEs, specs, RFCs, ADRs, runbooks); for documents, this skill does the drafting even when a documentation-writing skill also applies, then runs cold-reader on the finished draft. Not for code comments or the assistant's own prose to the user. Review-only requests on an existing document go to cold-reader alone."
allowed-tools: Read(~/.config/human-writing/personal-voice.md)
---

# Human Writing

Write in plain high-school English. State the point directly.

---

## Start here: read the format reference

Read the reference for the draft's format with the Read tool before writing any draft.

- When: every new draft, including when this skill is already loaded from an earlier draft in the conversation.
- Why: the sections below are shared across formats; the reference holds the rules for this one.
- How: the whole file, with the Read tool. Each reference is under 110 lines, so the full file fits in context.
- Do not read it with `cat`, `grep`, `head`, `sed`, or any other shell command, or bundle it into a shell call with other commands. A filtered or combined shell read drops rules the draft needs.

| If the user asked for | Read |
|---|---|
| A Slack message | [`references/slack.md`](references/slack.md) |
| An email (internal or external) | [`references/email.md`](references/email.md) |
| A pull request body / description, or a reply to a review comment | [`references/pull-requests.md`](references/pull-requests.md) |
| A GitHub issue (bug report or feature request) | [`references/github-issues.md`](references/github-issues.md) |
| A Jira work item (creating, rewriting, or rescoping one) | [`references/jira-work-items.md`](references/jira-work-items.md) |
| A Reddit post or reply | [`references/reddit.md`](references/reddit.md) |
| A meeting agenda | [`references/meeting-agendas.md`](references/meeting-agendas.md) |
| A persisted project document: docs, README, spec, RFC, ADR, design or discovery doc, planning doc, proposal, runbook, or reference material | [`references/docs.md`](references/docs.md) |

If no row matches, apply the rules in this file. Where a reference and the voice file disagree, follow the voice file.

---

## Natural phrasing

Use contractions, fragments, conjunction openers, and varied sentence lengths only when they fit the supplied text and the requested tone. Do not force variation to make the draft seem human.

## Core voice

The voice is plain, literal, and as short as the facts allow.

- Words: plain high-school English. Prefer common words.
- Reader: someone who scans. Keep sentences short.
- Connecting words (*because*, *so that*, *before*, *after*): only when the connection is itself information the reader needs.
- Literal language: state the mechanism or behavior. No metaphor, idiom, analogy, or wordplay. Standard technical terms are fine.
- Concrete names, verbs, and numbers. Introduce an unfamiliar system by saying what it does.
- Links: every work item key, pull request, issue, or dashboard page links to its URL. A bare ID or "the PR" with no link is unfinished.
- Importance: state facts and dependencies. Do not tell the reader how important they are.
- Scope: what the reader needs for an accurate picture. Leave out unrelated detail.
- Hedges: only when the evidence is incomplete.
- Filler qualifiers: remove *actually*, *obviously*, *essentially*, and *simply*.
- Repetition: state each point once. Do not restate it more grandly as a conclusion.
- *I*: when the user is the actor. Do not invent stylistic quirks on the user's behalf.

## Readable shape

A draft that carries more than about three separate facts takes a mixed shape:

- **Open** with one or two full sentences that say the point the way the sender would say it aloud, with no line that only announces the draft. A topic lead on a report to a Slack channel is fine. A recommendation belongs in the opening.
- **Body** as a list or labeled lines, one fact per item. An item can be a fragment: *Rollback script: in the PR.*
- **Close** with one full sentence that carries an ask or a next step that the source contains. Leave the close out when the source has neither.

State each fact once across the opening, the body, and the close. Above the item *March total: wrong by $412.*, the opening *The export is fixed, and one month needs a correction.* states the point, and *The export is fixed, and the March total was wrong by $412.* repeats the item. Keep the source's own hedge on a figure: *I estimate about 3 days* stays an estimate.

A draft with three facts or fewer stays as plain sentences. The shape follows the content: a single argument whose steps depend on each other stays as prose, and a format reference can set a different structure.

A long document, or a rewrite of existing prose into a document, takes a telegraphic pass. Read [`references/long-documents.md`](references/long-documents.md) and follow its steps.

- Long = more than about a screen: proposal, discovery doc, spec, design doc, runbook, skill file.
- Short sections and all messages: the shape above, no pass.

Bold the term a reader scans for, such as a status, a date, a name, or a decision.

- Where: a document, or a message longer than a few lines. None in a short message.
- Markup: the destination's own. A Slack message takes `*bold*`, as the Slack reference describes.
- Limit: one bold term per list item or paragraph.
- Not for emphasis or decoration.

## Labels

Text in a fixed position is a label: link text, a heading, a table header, a caption, a legend, a button, a file name.

- Words: the short label that readers expect in that position, such as *Raw data*, *Source*, *Method*, *Download*.
- Form: a noun phrase with no closing period. The rules for full sentences apply to prose only.
- Content: name the destination or the thing. Leave out a description of what is behind it. Write *[Raw data](url)* in place of *[Every row in the spreadsheet.](url)*.
- Titles: link text that is the destination's own title, such as a document or work item title, stays whole.
- Test: would a person who built this page by hand put these words in this position?

## Content fidelity

Text written on the user's behalf carries only what the user supplied or approved: every claim, commitment, and opinion.

- Tone and phrasing: match the user's.
- A required fact is missing: ask before drafting. For a best-effort draft, omit it.
- Never invent content or add editorial opinion.

Do not add:

- Commitments ("I'll add a note to CLAUDE.md", "I'll follow up next week")
- Apologies or fault-taking ("that one's on me")
- Opinions or editorial beyond the points discussed and agreed to by the user
- Promises of future work, even ones recommended earlier in the conversation.

## Personal voice (optional)

The user's voice file, loaded when this skill loads. Empty output means no voice file exists; skip this section.

!`cat ~/.config/human-writing/personal-voice.md 2>/dev/null || true`

Apply the voice file to every draft.

- Conflict with a format reference: follow the voice file.
- The line above shows an unexecuted command instead of file contents: shell execution is disabled for skills. Read `~/.config/human-writing/personal-voice.md` with the Read tool before drafting, and skip this section if the file does not exist.
- Setup: copy [`templates/personal-voice.md`](templates/personal-voice.md) to that path and fill it in.

## Lint the draft

Lint every draft before delivering it, with the Vale configuration that ships with this skill. The configuration matches the fixed-phrase subset of Banned forms. Write the draft to a temporary Markdown file, then run:

```
vale --config="${CLAUDE_PLUGIN_ROOT}/skills/human-writing/assets/.vale.ini" --output=JSON "<draft.md>"
```

If `${CLAUDE_PLUGIN_ROOT}` is unset, resolve `assets/.vale.ini` relative to this SKILL.md's directory.

Triage the alerts by severity:

- **error:** banned outright. Fix every one.
- **warning:** banned in a specific position (a message opener, a message closer) or relaxable by the personal voice file. Fix it unless the exemption applies. Keep a link-text period alert when the period belongs to an abbreviation, such as *Acme Inc.*
- **suggestion:** banned only in its metaphorical or workplace sense. Keep a literal or standard technical sense (an upstream branch, a coverage gap); fix the rest. Keep a staccato alert when each flagged sentence states its own fact: *Deploy done. Tests pass. Rollback script is in the PR.* Keep a stand-in subject alert when the phrase is a standard technical one, such as *the script walks the directory tree* or *the request reaches the server*; otherwise name the thing that acts. Keep a filler alert when the source states that value, such as *Required env: none*; otherwise delete the row, the column, or the line. Keep a link-text length alert when the text is the destination's own title.

Re-run after fixing until no unexempt alert remains, then deliver.

- Exempt: alerts inside verbatim quotations or text the user asked to preserve exactly.
- Coverage: the lint sees only fixed phrasings. The full Banned forms section applies to everything it cannot match.
- `vale` binary missing: tell the user once to install it with `brew install vale` (<https://vale.sh/docs/install>), then check Banned forms by rereading the draft.

## Reread against the source

After the lint is clean and before delivering, compare the draft with the source and fix three things:

1. An opening that names something a body item also states. Cut it from the opening.
2. A table cell or a label whose content the source does not contain. Delete it.
3. A source fact that the draft is missing. Add it.

## Delivering the draft

Pick the destination in this order:

1. The delivery destination that the personal voice file names.
2. A tool that saves the text as a draft inside the destination medium (an email drafts folder, a Slack draft). Reply with one line saying where the draft is; do not repeat the draft text in the reply.
3. Otherwise, the draft text only, so the user can copy and paste it. The reply begins with the draft's first word and ends with the last: no delimiters, labels, intro, commentary, or questions, and no output-style formatting such as a verdict line or closing offer. This overrides your output style.

The draft stays unsent and unpublished in every case.

- Sending: only on an explicit instruction from the user.
- The user asks to see or adjust the draft in the conversation: output the draft text in the chat, even when a destination tool exists.
- A format reference requires telling the user something the draft must not contain (for example, retyping an @-mention): one line after the draft, separated by a blank line, and nothing else.

---

## Banned forms

`MUST` and `MUST NOT` are requirements. Ignore them only when the user explicitly asks.

- Relaxed: a ban that the personal voice file names in a *Rules to relax* section.
- Scope: generated prose only. Verbatim quotations, code, commands, error output, URLs, and text the user asks to preserve exactly are outside it.
- Exempt: literal technical senses, such as *upstream branch*, *coverage gap*, *robust to malformed input*.

- **Typographic dashes:** MUST NOT use `—` or `–`. Use a comma, period, parentheses, colon, or rewrite the sentence. ASCII hyphens are fine.
- **Subculture and corporate markers:** MUST NOT use metaphorical *load-bearing*, *lever*, *sits on*, *sits on top of*, *rests on*, *upstream*, or *downstream*. MUST NOT use *crux*, *cruxy*, *update on X* when it means changing a view, loose *prior*, *evidence base*, *X is doing the work*, *the actual question is*, workplace *alignment*, workplace *bandwidth*, *circle back*, *close the loop*, *stakeholder*, *deliver value*, or *value-add*. MUST NOT use game framing such as *side quest*. State the literal relationship or name the people involved.
- **Stock AI language:** MUST NOT use *delve into*, metaphorical *navigate*, *leverage*, *landscape*, *gap*, *robust*, *pivotal*, *crucial*, *vital*, *foster*, *cultivate*, *multifaceted*, *nuanced*, *harness*, *unleash*, *empower*, *tapestry*, *journey*, *embark*, *serves as*, *stands as*, *underscores*, *highlights*, *a testament to*, *at its core*, *it's important to note that*, *context-aware*, *discover* when it means *find*, or *in today's [adjective] world*. Use a common word or state the specific fact.
- **Inflated significance:** MUST delete inflated adjective chains or replace them with specific facts the user supplied. MUST NOT follow a factual statement with a claim about what it represents or accomplishes.
- **False agency:** MUST name the actor. Write what a person, team, survey, or buyer did instead of saying a complaint became a fix, a decision emerged, data spoke, the market rewarded, or culture shifted.
- **Stand-in subjects:** MUST NOT make a thing the subject of a verb that belongs to something else, or of a verb for a person's thought, speech, or movement: *a small task reaches the target*, *the function lives in utils.ts*, *the fix lands in main*, *the hook knows which session it is in*. Name the thing that acts and use a plain verb: *the context that a small task uses grows past the target*, *the function is in utils.ts*, *the fix is merged to main*, *the hook reads the session id from its input*. Standard technical phrases are fine: *the script walks the directory tree*, *the request reaches the server*.
- **Negative parallelism:** MUST NOT use *not X, but Y*, *X, not Y*, *I didn't do X. I did Y.*, or *Not X. Not Y. It's Z.* State Y directly. Short corrective instructions such as *go left, not right* are fine.
- **Rhetorical Wh-openers:** MUST NOT use a *What*, *When*, *Where*, *Which*, *Who*, *Why*, or *How* opener as a rhetorical setup. Openers that state a time or a condition (*When the build finishes...*, *If the test fails...*) are fine, and so are genuine questions.
- **Rhetorical setups:** MUST remove *What if...?*, *Here's what I mean:*, and *Think about it:* when they only announce the next point.
- **Distant narration:** MUST name the actor instead of using claims such as *Nobody designed this*, *People tend to*, or *This happens because*.
- **Staccato declaratives:** MUST NOT split one thought across a run of short same-shape sentences: *Four decisions shape what gets built. Each heading names who decides. The final section lists my defaults.* Join the facts into one sentence: *Four decisions need input from their owners before the design document is final.* MUST NOT follow a clear statement with a short sentence that only adds to it: *Access to the best models has made engineers much more productive. Please keep it.* Put the addition inside the statement or delete it: *Access to the best models has made engineers much more productive and should continue.* Short sentences are fine when each states its own fact, in any number: *Deploy finished at 14:10. Error rate is back under 1%. Rollback script is in the PR.* List items and labeled lines are exempt.
- **Repeated "So" openers:** MUST NOT open more than one sentence in a document with *So* as the conclusion connector: *So each set is a copy. So nothing compounds. So Security cannot trace it.* Vary the connector (*therefore* mid-sentence, *consequently*, *as a result*, *which means*) or restructure so the consequence follows without one.
- **Dramatic fragments:** MUST NOT use sequences such as *Noun. That's it. That's the thing.* Use a complete sentence.
- **Reaction fragments:** MUST NOT write a fragment that only comments on a fact: *Worth calling out.*, *Not ideal.*, *A subtle bug.* Delete it, or state the fact it points at in a full sentence. A fragment that states a fact is fine: *Deploy done.*, *Checked the logs, nothing unusual.* List items and labeled lines are exempt.
- **Verbless noun-phrase sentences:** MUST NOT punctuate a bare noun phrase as a sentence, either as a standalone label (*Constraint as opportunity.*, *The button as a promise.*) or as an opening line posing as a sentence (*A small tool with a big job.*). Give it a verb. Headings, captions, list items, and labeled lines are exempt.
- **Sentence labels:** MUST NOT write link text, a heading, a caption, or a table header as a sentence, or as a description of its target: *[Every row in the spreadsheet.](url)*. Use the label that readers expect in that position: *[Raw data](url)*. A destination's own title is exempt.
- **Unsupported absolutes:** MUST NOT use *every*, *always*, *never*, *everyone*, or *nobody* unless the evidence supports the claim.
- **Self-labeled tone:** MUST NOT describe your own message's tone or motive: *no agenda*, *just curious*, *honest question*, *to be honest*, *genuinely*. Saying it signals the opposite.
- **Closing offers:** MUST NOT end a draft with an offer or well-wish: *Happy to help*, *Let me know if you have questions*, *Hope that helps*. End when the content ends.
- **Validation openers:** MUST NOT open with *You're right*, *You're absolutely right*, *Fair point*, *Good call*, or *Great question*. Respond to the point itself.
- **Document self-narration:** MUST NOT describe the document to the reader, either as an opener (*This document covers...*) or mid-document as navigation (*Each heading below names...*, *The final section lists...*). State the point itself; headings do the navigating.
- **Triad summaries:** MUST NOT use slogan-like or padded triads. Keep factual sets of three and phrase each item plainly.
- **Bare internal identifiers:** MUST NOT use a ticket number, requirement or decision ID, codename, or API name as if it explains itself. Name the thing in plain language first, identifier second: *the catalog (PROJ-5411)*, never a bare *C1*, *D-05*, or *ListRules*. Platform forms that need the bare identifier, such as *Fixes #123* in a PR body, are exempt.
- **Process counts:** MUST NOT report verification bookkeeping in reader-facing text: *proven twice*, review-round tallies, agent counts. State the claim once. Keep counts that are themselves the fact, such as *7 repos* or *zero alerts*.
- **Counted lead-ins:** MUST NOT introduce a list by counting it or by saying how many of its items matter: *I hit seven problems, and five of them will show up on ordinary READMEs*, *Three changes:*. Let the list carry its own length, and refer to an item by what it is, never by its position (*the first and third*). Keep counts that are themselves the fact, such as *51 tests pass*.
- **Change narration:** MUST NOT narrate a file's history inside the file: *updated after review*, *previously*, *no longer*, *as discussed*. State only what currently is. History belongs in commit messages and PR bodies.
