# Context: Slack

Keep a Slack message shorter than documentation, and link to the PR or document for details.

- Delivery: per the SKILL.md delivery order. A Slack draft tool when one is available (see *Drafts through MCP tools* for its formatting workaround), otherwise the draft text only in the chat.
- Fenced code blocks in chat output: only when they are part of the message.
- Details in the message itself: when the information is time-sensitive or the reader may lack access.
- Questions: answer only what was asked.
- Updates: what changed and any required action.

## Shape by kind of message

A Slack message stays warmer than a document: the longer the text, the more telegraphic it gets, and a short message keeps full sentences around a telegraphic body that is there only for skimming.

A report to a channel, such as a status update or an incident summary:

- Topic lead: welcome, as a short lead-in on the opening sentence (*Search reindex update: ...*) or as a bold title line.
- Opening: one to three warm full sentences that carry the headline facts and numbers. A word the sender would say aloud is fine: *Luckily, no customer was charged twice.*
- The opening may name what a body item expands, and the reread check on the opening does not apply. A number stated in the opening gets no body item of its own.
- Body: labeled lines, with words cut inside each item. *Done:* 2 regions reindexed Monday.
- Close: one warm full sentence that is only the request or the invitation. No label on it, and no frame such as *Nothing to do for anyone, except*.

A request to one person:

- Opening: the question and the deadline, in full sentences.
- Body: the evidence, as a plain list.
- Close: the estimate and the recommendation, in full sentences. The recommendation goes here and stays out of the opening.
- Do not tell the reader what they already know, such as what they own.

Labels depend on the items:

- Items of different kinds, such as done, stuck, and fallback: one label each.
- Items that are all evidence for one question: no labels.

## A message about a work item

Link the work item instead of repeating it in the message.

- Say the one thing that can't wait.
- Ask what only the reader can answer, with sufficient detail that they don't need the background.
- Evidence and the other questions: on the work item.
- Anything we already know: don't ask it.

## Voice

One-line and two-line messages may omit *I* and *we*: "Checked the logs, nothing unusual."

- List items: may omit the subject, in a message of any length.
- Opening and closing sentences of a longer message: keep the subject.
- Engineering shorthand where the audience expects it: fwiw, iirc, lgtm, afaik. Lowercase. Do not spell them out solely to sound formal.
- Acknowledgments: brief. "Thanks! Fix is in PR #432."
- Skip *Great question*, *Absolutely*, and *Hope that helps*.
- Exclamation points: no more than one per message.
- A question ends on the question. No closer that repeats it or says the sender will fill something in.

## Structure

Use a list when separate items need to be scanned, with the opening sentence above it and the ask or next step below it.

- A single point: prose.
- List items can mix phrases, sentences, and sub-points.
- No formatting for decoration.

## Markup

The destination decides the markup form, and the two forms do not overlap for links.

- A draft the user copies into the Slack composer: `[text](url)` links and `*bold*` with single asterisks. The composer converts those on paste. `<url|text>` shows up literally there, and standard-markdown `**bold**` fails.
- A message an agent sends or drafts through the API, including MCP draft tools: Slack's own `<url|text>` links. `[text](url)` markdown is not reliably converted on that path.
- Path unclear: ask, or default to composer form. The user pastes far more often than an agent posts.

## Drafts through MCP tools

The drafts path (MCP draft tools) carries no formatting at all.

- Cause: Slack's hosted MCP server strips every marker it advertises, including `[text](url)`, `<url|text>`, `*bold*`, `**bold**`, headers, and code (open bug, slackapi/slack-mcp-plugin#121).
- Default for a draft with any formatting: wrap the whole body in a triple-backtick fence. The fence bypasses the broken converter, so composer-form markup (`[text](url)`, `*bold*`) arrives intact inside a code block.
- The user's steps: copy the text out of the block, paste it into the composer (which converts the markup on paste), delete the fenced draft.
- Unfenced plain text with bare URLs: only when the user will send the draft as-is without a paste step. Do not end a line with a URL there; a related converter bug can garble the following line.

## Mentions

Pasted text never creates real @-mentions; names arrive as plain text. Write the plain name and tell the user once, outside the draft, to retype the `@` in the composer if they want the person notified.

## Questions in a channel

In a channel with several readers, address a question to the person who owns that decision by name, never to an unaddressed "you".

- Implementation and review calls: the lead developers.
- Ownership and staffing calls: the manager.
- Separate questions to separate owners: separate numbered items.

## Arguing from evidence toward a decision

A message that argues from evidence toward a decision ends on the sender's direct recommendation.

- Opening: connect to the recipient's own words and say what the message changes.
- Each observation: one bullet stating the behavior and its consequence. Mechanism and counts go in the thread if anyone asks.
- Background, such as which change fixes what: a single pointer line.
- Assumptions: name them outright ("I assume you meant...").
- No offers of demos, reproductions, or further work at the end; the reader will ask.
