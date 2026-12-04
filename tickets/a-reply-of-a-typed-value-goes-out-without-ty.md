---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/4041a10e535fa13ab98b998805db3448024eaecd
---
# Fix: a reply of a typed value goes out without `ty`

From `find-op-and-re-that-travel-without-ty`; rule in notes/untyped-messages-are-suspect-2026-11-27.md.
Values whose type is plain at the reply go out untagged (19 expected outputs):
`core_types/structure_literal.test.js:77` (`s = a, b; return ...s`, `a Integer`),
`core_types/list.test.js:98` (`return tail: t` from a `List[Integer]`), `keywords/catch.test.js:268`
(`#f(123)` caught), `functions/clause_lists.test.js:106` (`"yes" -> 1`), `functions/params.test.js:329`
(one helper asserting 8 tests).

Decide: a spread of a local annotated `Object` (9 outputs: `structure_literal.test.js:228,294`,
`core_types/structure.test.js:212`, `implicit_return.test.js:401`). The annotation erases the types
its values had at the source: is the reply untyped by right, or does `Object` keep its fields' tags?

Want: the plain cases carry `ty` on every target; the `Object` question answered first.

## Decision (2026-12-01, the user)

A spread of an `Object`-annotated local is tagged by value: an Object keeps each field's tag from
where it was made, and `Object` only hides them from the compiler.
