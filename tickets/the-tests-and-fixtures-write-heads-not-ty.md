---
created: 2027-01-01
---
# The tests and fixtures should write heads, not `ty`

Child of `wire-values-carry-their-types-in-their-heads`, after `the-front-end-gives-each-value-its-wire-head`.

Today: `ty:` is written 7,482 times in 483 test files, beside the wire fixtures and matrices.

Expect: a script (kept, run once) rewrites each message's `op` args and `re` with its `ty` into heads, as
`notes/wire-values-carry-their-heads-2027-01-01.md` has them (`re: [2, 3], ty: ':Point'` to `re: [':Point', 2, 3]`; `ty: 'Integer'` dropped), and `%` forms to
`=`; what it can't rewrite listed and done by hand. Reviewed by a sample of each kind. Red on every target
until each runtime's child.
