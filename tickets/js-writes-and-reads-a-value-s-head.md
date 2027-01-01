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
