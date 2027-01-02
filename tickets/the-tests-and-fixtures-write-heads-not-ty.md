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

As the design stands (the parent's Expect): an address under its receiver head, `#<…>` dropped
(`re: '#<:~Box:1>', ty: ':~Box'` to `re: [['&', ':~Box'], ':~Box:1']`, a function value `['&', ':~g']`, an
actor `['&', ':']`); a List by its element's type, `[['List', 'Integer'], 1, 2]`, a List of one its one element
(`re: 7, ty: ['=t', 'List', 'Integer']` to `[['List', 'Integer'], 7]`); a Map by its entry's; a Blob and a Type
under their own heads; Text's `\#<` escape dropped. The script lives in `scripts/`; the board's tests
(`kanban/bv/__tests__`) and the wire's (`__tests__/wire`) are rewritten alike. A test that sends a wrong or
missing tag and expects the error checks a rule of `ty`: each is listed and rewritten by hand to the rule that
replaces it.
