# Extending the cold-reader lint rules

The ColdRead rules are in `assets/styles/ColdRead/`, one file for each defect family.

- Team identifiers that are real vocabulary: add them to the `exceptions` list in `BareTicketId.yml`.
- A new phrase family: a new rule file.
- Keep the set small. A rule belongs here only if it meets both of these conditions.
  - The cold reviewer misses the defect family.
  - The family has a fixed phrase pattern that a regular expression matches with few false alerts.
- Tone, stock phrases, and typography: these belong to the human-writing skill.
- Internal names of the organisation: no lint rule. The cold reviewer reports an unexplained name on each pass. The claim around the name decides if it needs an explanation. The audience vocabulary ([`audience-vocabulary.md`](audience-vocabulary.md)) and the test in step 6 of the skill make that decision.

## Conditional rules

A rule with `extends: conditional` must capture the term in its `second` pattern with a plain group.

- With a non-capturing group, one match anywhere in the document cancels every `first` match for every term. The rule then reports nothing, and the document looks clean.
- `BareTicketId.yml` shows the correct form.
- Add a fixture for each new conditional rule that proves the rule still reports an alert.
