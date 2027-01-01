---
created: 2027-01-01
---
# Erlang should write and read a value's head, with no `ty`

Child of `wire-values-carry-their-types-in-their-heads`, after `the-tests-and-fixtures-write-heads-not-ty`.

Today: erlang writes a message's `ty` and reads an arriving value by it.

Expect: erlang writes each value as the tree heads it and reads an arriving value by its head (`notes/wire-values-carry-their-heads-2027-01-01.md`), no
`ty` written or read; a one-slot `["=", x]` refused as malformed. The shared runtime tests green on erlang.
