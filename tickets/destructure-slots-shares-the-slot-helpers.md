---
created: 2026-12-08
---
# `destructureSlots` shares the slot helpers

Follow-up of `a-lambda-s-param-typing-is-one-path`. `destructureSlots` (src/validate.js, from
`a-destructure-s-names-take-their-reply-slots-types`, Accepted, not on `main` when that ticket was
done) has its own reading of a signature's slots and its own class-method lookup (supertype walk,
appended constructor clauses), beside `valueTypeOf`'s and `typeLambdaParams`' `subSlots`, and
reads the AST from `run.ast`.

Want: it uses the shared helpers (`entrySlots`, `slotFor`, `replySlotsOf`, `oneReplyShape`), and
one class-method lookup serves the three. Starts once that ticket has landed.
