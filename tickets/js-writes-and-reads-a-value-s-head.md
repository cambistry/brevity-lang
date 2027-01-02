---
created: 2027-01-01
---
# The js target and the browser should write and read a value's head, with no `ty`

Child of `wire-values-carry-their-types-in-their-heads`, after `the-tests-and-fixtures-write-heads-not-ty`.

Today: js and the browser write a message's `ty` and read an arriving value by it.

Expect: js and the browser write each value as the tree heads it and read an arriving value by its head (`notes/wire-values-carry-their-heads-2027-01-01.md`), no
`ty` written or read; a one-slot `["=", x]` refused as malformed. The shared runtime tests green on js and the browser.

Also: the js runtime's branches that read an `op` array as a chain (src/codegen/javascript/classes.js, near
`Array.isArray(message.op)`) read a form no message has: they go.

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
- **The js hosts speak it too:** the wire host (`wire/*.mjs`) and the board's system modules
  (`kanban/bv/system/*.mjs`) write and read heads, not `ty`; `src/codegen/wire_json.js` writes a number by its
  value's kind, not by a slot's tag. `~/code/kulakanban` runs a copy of `kanban/` on this checkout's `wire`:
  copied once this lands.
