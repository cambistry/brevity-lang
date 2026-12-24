---
created: 2026-12-22
commit: https://github.com/cambistry/brevity-lang/commit/7b548601c2df069724b7a22277884b7939518c37
---
# The front end types once

notes/codegen-decides-nothing-2026-12-22.md decision 3. Beside `validate-s-body-checks-read-ty`, `one-answer-to-what-a-call-replies`
and `the-receiver-lookups-still-matching-one-type` (validate's share), this is the rest of the
front end: `as_check.js` (14 `inferType`/`inferExpressionTypeEnc` calls), `call_types.js`,
and the parser's guessing passes (`settleSortFunctions`, whose scope map guesses which names are
functions before the typer runs; `list-sort-given-a-name-that-isn-t-a-function-compiles` was
sent back for growing it).

## Work

- Each pass that needs a type runs after the typer and reads `ty`; one that runs before it and
  needs a type moves after it (sort's key-or-comparator settled from the name's `ty`).
- `inferExpressionTypeEnc` and `inferType` called by nothing outside the typer; then deleted, or
  folded into it.
- Each check's message kept; a compile test for each refusal that moves.

## Tests (notes/front-end-tests-2026-12-22.md)

- The rule this ticket lowers is tested in `front`, against the tree's contract: the fields it adds
  to the contract (`the-tree-contract-and-its-check`) each with a `front` test, its refusals there.
- Its end-to-end tests narrowed to rendering cases: one per node kind and field value, per target,
  built from source. A shape that only re-checks the rule in a target is dropped once `front` holds it.

## Decisions

2026-12-23, defaults taken in working it:

1. **Its share:** `as_check.js`, `type_value_reads.js`, and the parser's two guessing passes
   (`settleSortFunctions`, `settleIndexedRefs`). validate's own calls are its siblings'
   (`validate-s-body-checks-read-ty`, landed, `one-answer-to-what-a-call-replies`,
   `the-receiver-lookups-still-matching-one-type`); `return_shapes.js` and `call_types.js` are
   what a call replies (`one-answer-to-what-a-call-replies`) and receivers' classes
   (`the-receiver-lookups-still-matching-one-type`).
2. **A file's header stays typed in extract,** before the typer: a param's type from its default,
   a type namespace's values, the parser's guess at an untyped cell. The interface is written from
   extract's result, so these can't follow the typer without deciding when it's written. Filed:
   `a-file-s-header-is-typed-before-the-typer-runs` (top of To Do).
3. **`List.sort`, `over` and `reduce` given a function by name are settled by the typer,** from the
   name's `ty`: key or comparator, and whether it takes the element's index (wrapped in a lambda
   that passes it on, its names bound). This covers what `list-sort-given-a-name-that-isn-t-a-function-compiles`
   asks for once sent back (key or comparator from the typed tree; the parser's scope deleted;
   `h = mk()`, an `if` and a lambda's untyped param sort), with its refusals for a non-function,
   `Anything` and `Function`.

## Done

- `as_check.js` and `type_value_reads.js` read the typer's types: no `inferType`; a name's type
  from its binding (`valueTy`, src/shape_holds.js, one helper for both).
- The parser's `settleSortFunctions` and `settleIndexedRefs` are deleted. The typer settles a
  `List.sort` by name (key or comparator, `sortsByKey`, src/list_methods.js) and an `over`/`reduce`
  by name (`indexedRef`: a lambda passing the index on, its names bound), from the name's `ty`.
- What a `&f` reaches is settled once, in the front end, by its name's binding: `FnRef.reaches`
  (src/names.js `reachOf`) is `function` (a declared function's op), `lambda` (a local bound to a
  lambda, at its arm) or `value` (a function value a param, a local or a cell holds), and
  `FnRef.read` is the read of that name, lowered by the passes after as any read is (src/tree_contract.js;
  `__tests__/front/functions/fn_ref.test.js`). JS, Erlang and Rust sort, `over` and `reduce` read
  them: a lambda's param named as another function's local is the value it's given, and a file's
  cell holding a function is read as a cell.
- Covers `list-sort-given-a-name-that-isn-t-a-function-compiles` (its send-back's ask: the typed
  tree settles it, the parser's scope deleted). Moving that ticket is the user's call.
- Left: a file's header typed in extract (decision 2), filed
  `a-file-s-header-is-typed-before-the-typer-runs`. Found on `main` too, filed in Exterminate:
  `a-list-of-functions-typed-by-its-bind-is-refused`.
- Gate: every corpus source on js/erlang/rust, branch vs `main`. Changed: 3 sources drop a
  run-time `as` check the typer proves (`Text|null`, `Integer|Decimal`); 6 forward a tail
  `return b.get()` on an actor in a cell whole. The sort and index moves change no output.

### Probed

| Shape | main js/erl/rust | branch js/erl/rust |
|---|---|---|
| `List.sort(xs, &h)`, `h = &larger` | 'h' is not defined (all) | sorts (all) |
| `&k`, `k = mk()` returning `&larger` | not defined (all) | sorts (all) |
| `&e`, `e = if (c) &larger else mk()` | not defined (all) | sorts (all) |
| `List.map(fs, (f) -> List.sort(xs, &f))`, untyped lambda param | not defined (all) | sorts (all) |
| sort by an Integer / union / term name | not defined (all) | "isn't a function" refusal |
| sort by a param of `Anything` / `Function` | not defined (all) | can't-tell-key-from-comparator refusal |
| sort by a file function, a local lambda, a typed param | sorts (all) | sorts (all) |
| `over(xs, &at)`, `(x, i)` file function | indexed (all) | indexed (all) |
| `over` of a local `(x, i)` lambda | indexed (all) | indexed (all) |
| `over(xs, &f)`, `f (Integer, Integer) -> (Integer)` param | `ex: error` (all) | indexed (all) |
| `reduce(0, xs, &add)` and of a 3-arg param | folds / `ex: error` (all) | folds (all) |
| `over` by a function taking 3 | not probed at runtime | refused at compile |
| `as` on a `Text\|null` / `Integer\|Decimal` value | run-time check | no check, same replies |
| tail `return b.get()`, actor in a cell | reply rebuilt | forwarded whole, same reply |

| `List.map([&larger], (g) -> List.sort([1, 3], &g))` beside a local `g` (send-back 1) | `'g' is not defined` (all) | `[3, 1]` (all) |
| `List.sort([2, 8], &fc)`, `over(xs, &fp)`, `reduce(0, xs, &fw)`, a file cell holding a function (send-back 2) | `'fc' is not defined` (all) | `[8, 2]`; `[10, 21]`; `20` (all) |
| the same in a class's handler: `&g` a local lambda, `&fc`, `over([1], &fd)` | not probed | `[[3, 1], [3, 1], 2]` (all) |
| `&h`, `h = &smaller`; `&g` in a nested lambda; a lambda's param named as a file function | not probed | sorts by it (all) |
| a class's function `(f …) -> over([n, n], &f)` given a local lambda | `ex: error` (all) | `[3, 4]` (all) |
| a class's handler naming a file function, `List.sort(…, &larger)`, `ov(&plus)` | js, erlang `ex: error`; rust sorts, `ov` `ex: error` | the same (filed: `a-class-naming-a-file-function-by-reference-errors`) |
| gate, the send-back's commit alone (every corpus source, 20,328 outputs) | — | 3 changed: 2 erlang `(H)(Item_)` (parens on a fun called); 1 rust, a lambda's param `a` shadowing a destructured `a` read as the param, where it read the outer `a__1` (`checks_meet_types`, compile-only: it didn't build) |

Not probed: Rust `over` statement of a param (the expression path is).

## Sent back from review (2026-12-23)

1. **A `&f`'s arm is decided per target, and Rust is left wrong.** `boundToLambda` (src/names.js)
   chooses between a local lambda and a function value in the JS and Erlang codegens, each on its
   own (memory/compiler.md: an address's arm is a shared rule). Rust has no such check:
   ```brevity
   @shadow = {
     g = (t Text) -> Text.size(t)
     return List.map([&larger], (g) -> List.sort([1, 3], &g))
   }
   ```
   | | `main` | branch js | branch erlang | branch rust |
   |---|---|---|---|---|
   | `shadow` | `'g' is not defined` | `[3, 1]` | `[3, 1]` | `ex: as Text: got Integer` |
2. **Sorting by a file constant now compiles, then fails on every target.**
   ```brevity
   larger = (a Integer, b Integer) -> a > b
   fc (Integer, Integer) -> (Boolean) = &larger
   @cell = { return List.sort([2, 8], &fc) }
   ```
   `main`: `'fc' is not defined` (wrong too). Branch: JS `ex: error`, Erlang doesn't compile
   (`syntax error before: '('`), Rust doesn't build (``cannot find value `fc` in this scope``).
3. **Conflicts with `ty-is-the-one-type-field`** (accepted, to land first) in
   src/codegen/javascript/expressions.js and src/codegen/erlang/expressions.js.

The same on `main`, not this branch's: `List.sort([n, n + 5], &larger)` in a private class's
handler, and a class's function `(f (Integer, Integer) -> (Integer)) -> over([n, n], &f)`, both
`ex: error` on JS and Erlang.

Before readying again:
1. The front end decides whether a `&f` names a local lambda, by its binding, and writes it on the
   `FnRef` as a field in the tree's contract, with a `front` test. JS, Erlang and Rust codegen read
   that field; `boundToLambda` leaves codegen. `shadow` replies `[3, 1]` on every target.
2. Sorting and `over` by a file constant holding a function run on every target, with a runtime
   test.
3. Rebase onto `main` once `ty-is-the-one-type-field` has landed, its conflicts resolved.

### Answered (2026-12-24)

1. **What a `&f` reaches is decided in the front end** (`FnRef.reaches`, `FnRef.read`, in the tree's
   contract, `__tests__/front/functions/fn_ref.test.js`); `boundToLambda` is gone, and JS, Erlang
   and Rust read the fields. Rust's inlined lambda (a map's, a fold's, a sort's) binds its params
   over an enclosing local's of the name (`inRustLambdaScope`). `shadow` replies `[3, 1]` on every
   target (`core_types/list_sort`, `shadowed`).
2. **Sorting, `over` and `reduce` by a file's cell holding a function** run on every target
   (`core_types/list_sort` `byCell`, `core_types/element_index` `byCell`): the cell is read as a
   cell (`FnRef.read`), and Erlang's call of a fun value is parenthesised.
3. **Rebased onto `main`** (f74163ecc), after `ty-is-the-one-type-field` landed. Conflicts in
   src/codegen/javascript/expressions.js (main's `fnValueTy` import beside this branch's) and
   src/codegen/erlang/expressions.js (main's element tags `tys` on `erlEachCall` beside this
   branch's lambda and value arms): both kept.

The gap `main` has too, a class naming a file function by reference: filed in Exterminate,
`a-class-naming-a-file-function-by-reference-errors`.
