# Context: Email

Answer only what was asked, and link to detailed source material instead of copying it into the email.

- Delivery: per the SKILL.md delivery order. The user's email drafts when a tool can save there, otherwise the draft text only in the chat.
- Internal email: can omit the greeting and sign-off.
- External email: may use a brief greeting and sign-off, such as "Howdy Alex," and "Cheers."
- Skip *I hope this finds you well*.
- A question ends on the question. No closing sentence that repeats it.

## Drafts created through the Gmail API

Build the MIME body as `text/html` (one `<p>` per paragraph) with a plain-text alternative part, never bare `text/plain`.

- Cause: a plain-text draft locks Gmail into plain-text compose mode, and Gmail hard-wraps plain-text bodies at about 78 characters on send. The draft looks fine in the compose window, but the recipient gets line breaks mid-sentence.
- With `email.message.EmailMessage`: `set_content(text)` for the fallback, then `add_alternative(html, subtype="html")`.
