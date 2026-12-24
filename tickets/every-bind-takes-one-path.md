---
created: 2026-12-23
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

## From `codegen-reads-a-param-s-and-a-bind-s-type-from-its-binding`'s review (2026-12-23)

That ticket's decision 2 expected that after the tuple work a bind never holds a tuple, so the
"tuple written out" case would leave the mark and the bind paths' tuple branches would go. But
`...t = v` stays a bind holding a tuple (notes/tuple-is-no-type-2026-12-23.md), so:

- Tuple binds carry `Assign.decoded`: `...p0 = (a: 1, b: "x")` prints
  `p0 (a: Integer, b: Text) decoded` (`__tests__/front/bind.test.js`), as do `__tuple_slot1` and
  `__built_object1`. On `main` before it, the same binds carried `typeInferred`.
- The whole-or-one branches remain, 28 in codegen, as `isTupleTy(bindTy(s))` /
  `holdsTuple(s)`.

Merging the paths, this ticket says what a tuple bind's mark means ("decoded as its type", where
its type is its slots'), or drops it.

## Decisions (2026-12-23, in building it)

1. **The mark goes, a tuple bind's included** (the default the ticket offered: dropped). A bind's
   type is its binding's `ty`; `Assign.declared` says only that it was written. No front-end
   pass guesses a target's representation (`typeUntypedBinds`, `INFERRED_BINDS` and
   `checkTypedValues`' mark are gone from src/validate.js).
2. **What `declared` decides, and nothing else:** a written type asks an actor's or an
   instance's address for it (`$as`), on every target. An untyped bind of an address holds it.
3. **A remote reply bound to a data type is checked as it** in the front end (src/as_check.js),
   typed or not: `n = Svc.note()` with `note () -> (Text)` is lowered as `n Text = Svc.note()` is.
   `isDataType` (src/type_enc.js) names a data type: a builtin or a term, not `Anything`, an
   actor, a function or an instance.
4. **Rust: a call whose reply's type isn't data, its type not written, binds the reply as it
   came** (an instance, a forwarded tuple). That is rust's rendering of the bind's type, not a
   second path.
5. **Rust: whether code gives a `Value` is read off its node** (`givesValue`,
   src/codegen/rust/types.js), never its text. What can't be read off the node's kind is recorded
   on it where its code is made: a call converted at the site (`CONVERTED`), an instance's reply
   taken to its one value (`ONE_TAKEN`), arithmetic on anything (`DYNAMIC_ARITH`).
6. **Rust: one renderer of a bind's value** (`rustBindValue`), used by the branch, the lambda
   body, the inlined body and the branch-bind sites. The body's dispatcher (`genRustTypedBind`)
   keeps its statement-emitting arms (sends awaited, constructions, destructured replies), which
   push lines a value can't hold; its generic arm reads `givesValue` too.
