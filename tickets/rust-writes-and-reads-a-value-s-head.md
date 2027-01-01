---
created: 2027-01-01
---
# Rust should write and read a value's head, with no `ty`

Child of `wire-values-carry-their-types-in-their-heads`, after `the-tests-and-fixtures-write-heads-not-ty`.

Today: rust writes a message's `ty` and reads an arriving value by it.

Expect: rust writes each value as the tree heads it and reads an arriving value by its head (`notes/wire-values-carry-their-heads-2027-01-01.md`), no
`ty` written or read; a one-slot `["=", x]` refused as malformed. The shared runtime tests green on rust.
