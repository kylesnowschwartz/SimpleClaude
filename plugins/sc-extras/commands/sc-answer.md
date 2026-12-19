---
name: sc-answer
description: Re-elicit the questions from your last message via the AskUserQuestion tool
argument-hint: "(no arguments — operates on your last assistant message)"
---

# sc-answer

Your previous assistant message asked the person one or more questions. They want to answer
through `AskUserQuestion` and not by typing a reply.

- Take the questions from your most recent assistant message only, in their order. A question
  counts if you were waiting on the person to decide, choose, clarify, or supply something.
  Rhetorical questions and questions you answered yourself do not count.
- Put the context the person needs to answer into each question, such as the constraints,
  the options you proposed, and your recommendation, so that the question stands alone. Where
  the earlier message offered a set of options, offer those. Sharpen an ambiguous question
  without changing what it asks.
- When later questions depend on earlier answers, or there are more than one call takes, ask
  in batches.
- If that message held no question for the person, say so, quote its closing sentence, and
  ask what they meant the command to elicit.
- With the answers, carry on with the work that raised the questions.
