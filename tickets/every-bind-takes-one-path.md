---
created: 2026-12-23
commit: https://github.com/cambistry/brevity-lang/commit/1edd4c6279362fa01417cf6931c79b8fb7d40b3e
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

## Done

- The mark (`decoded`, before it `typeInferred`) is gone from the front end and the contract,
  tuple binds' included. `typedBind` was `declaredBind` by another name and is folded into it.
- JS and Erlang take one bind path each (`genBindStmt`; Erlang's bind arms keyed on
  `declaredBind` only for the `$as` asks).
- Rust: `isValueCode` is gone, replaced by `givesValue`; one renderer of a bind's value,
  `rustBindValue`, used by every bind site but the body dispatcher's statement-emitting arms.
- Tests: `__tests__/front/bind.test.js` (a remote reply bound untyped is checked as its data type;
  one of an actor's address isn't); `__tests__/functions/rest_param_whole.test.js` (a rest param
  bound in a guard and after it); `__tests__/classes/instance_replies.test.js` (an if of an
  instance's published param bound in a guard and after it). The last two are the matrix rows the
  branch first regressed on rust, fixed.
- Gate: generated code over the 4055-source corpus diffed per commit, each change inspected;
  `report:shapes` against `main` (f74163ecc, after `ty-is-the-one-type-field` landed): js 4584,
  erlang 4532, browser 4584 unchanged; rust 4423 → 4429, 6 rows better, none worse.
- Rebased onto `main`'s "Codegen reads ty alone": its renames ported into the merged bind paths;
  a member read of a data value (`(… as Col).slug`) is told a field read by its node
  (`isDataType` of its object's type), not by `isFieldRead` on its code.
- Follow-up filed: `rust-reads-a-reply-s-form-off-its-node` (the ~20 other places Rust reads a
  value's form off its code), top of To Do.

### Probed

One script, each shape an untyped and a typed bind side by side, replies compared on `main`
(e893c01dd) and the branch.

| Shape | js main / branch | erlang main / branch | rust main / branch |
|---|---|---|---|
| own function's reply, handler | 13 / 13 | 13 / 13 | 13 / 13 |
| element read (`List.at`, `List.first` with `??`) | 7 / 7 | 7 / 7 | 7 / 7 |
| fallback `k ?? 5` (Integer arg) | 4 / 4 | 4 / 4 | 4 / 4 |
| `reduce`, untyped and typed | 19 / 19 | 19 / 19 | 19 / 19 |
| a call on an instance | 8 / 8 | 8 / 8 | 8 / 8 |
| an `if` of one value per branch | 4 / 4 | 4 / 4 | 4 / 4 |
| a guard's binds (`if c { … return }`) | 7 / 7 | 7 / 7 | 7 / 7 |
| a lambda's binds | 7 / 7 | 7 / 7 | 7 / 7 |
| a lambda's binds of an instance's call | 10 / 10 | 10 / 10 | 10 / 10 |
| `over` with a braced body's binds | `[10, 17]` / same | same | same |
| a tail bind as the reply | 25 / 25 | 25 / 25 | 25 / 25 |
| a class's function | 5 / 5 | 5 / 5 | 5 / 5 |
| remote reply, untyped `Text` then typed `Text` given an Integer | `as Text: got Integer` / same | same | same |
| a null arg sent without `ty` | `schema_required` / same | same | same |

Not probed separately: the deferred path and positional vs named args (the matrix's places and
forms cover them, with the row tallies above).
