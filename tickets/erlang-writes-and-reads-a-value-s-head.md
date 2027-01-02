---
created: 2027-01-01
---
# Erlang should write and read a value's head, with no `ty`

Child of `wire-values-carry-their-types-in-their-heads`, after `the-tests-and-fixtures-write-heads-not-ty`.

Today: erlang writes a message's `ty` and reads an arriving value by it.

Expect: erlang writes each value as the tree heads it and reads an arriving value by its head (`notes/wire-values-carry-their-heads-2027-01-01.md`), no
`ty` written or read; a one-slot `["=", x]` refused as malformed. The shared runtime tests green on erlang.

Built on the second child (`the-front-end-gives-each-value-its-wire-head`, its Decisions 5–8):
- **Codegen writes heads as the front end gives them,** `slotTag.head` and the program's `heads`, as
  literals; the runtime has one writer (`put`) and one reader (`take`), which implement the note's grammar and
  decide nothing else. `slotTag`'s `tag` and its kinds, the `fn` kind among them, go with `ty`.
- **A receiver is `["&", addr]`, an instance `[["&", maker], addr]`:** `#<…>` and Text's `\#<` escape go, in
  writing and reading.
- **A number is read by its lexeme,** its head never naming a scalar; a slot takes its type's subtypes
  (Integer fills Decimal and Float).
- **The rules settled on `the-tests-and-fixtures-write-heads-not-ty`** (its Blocked questions: a test's Float
  and Decimal, which List heads fill which List params, `schema_required`) hold here as answered there.
