---
created: 2026-12-23
depends_on: codegen-reads-a-param-s-and-a-bind-s-type-from-its-binding
---
# Every bind takes one path

Follow-up of `codegen-reads-a-param-s-and-a-bind-s-type-from-its-binding` (its decision 1, option
A; the user, 2026-12-23). notes/codegen-decides-nothing-2026-12-22.md §2.

That ticket keeps the front end's mark (`typeInferred`, renamed and contracted there) that picks a
bind's typed or untyped path in each target. The mark is a guess about rust's representation,
made by expression kind (`INFERRED_BINDS`, src/validate.js): which values come out a `Value` to be
converted to the native type. It isn't a language rule.

## Want

- One bind path per target: `name: <ty> = <value rendered as ty>`, `ty` its binding's.
- One function per target that renders an expression as a type: rust converts where the
  expression gives a `Value`, decided by the expression's node, never by the generated text
  (`isValueCode`, a regex on code, goes).
- The untyped paths' cases folded in: a function value, an actor, a literal, a name, a
  destructure's source; rust's ~7 bind paths (src/codegen/rust/expressions.js, types.js) most of
  all.
- The mark goes, from the front end and the contract.

## Depends on

- `codegen-reads-a-param-s-and-a-bind-s-type-from-its-binding` (types read from bindings, the
  mark contracted), which itself waits on `tuple-is-no-type` and
  `no-tuple-in-the-typer-codegen-runtimes-or-wire` (a bind never holds a tuple).

## Gate

Generated code changes widely: gated by the matrix (each difference a report row turned green, no
row worse) and `npm run test` green. Scratch evidence (2026-12-23): keying on a written type alone
broke 340 rust tests in 16 files, mostly `E0308`; js and erlang one each.

## Tests (notes/front-end-tests-2026-12-22.md)

- The rule this ticket lowers is tested in `front`, against the tree's contract.
- Its end-to-end tests narrowed to rendering cases: one per node kind and field value, per target,
  built from source.
