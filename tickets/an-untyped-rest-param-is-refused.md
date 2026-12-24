---
created: 2026-12-23
commit: https://github.com/cambistry/brevity-lang/compare/main...t/an-untyped-rest-param-is-refused
---
# An untyped rest param is refused

From `no-tuple-in-the-typer-codegen-runtimes-or-wire`'s review (2026-12-23). The user: an untyped
`...rest` param "seems like a gaping hole in our system"; it is refused for now.

## Why

A rest param is the one tuple whose slots nothing in its source types: a destructure's rest
(`a, ...more = two()`) is typed by its source, statically, but a param's rest only by each caller.
Covering that took machinery that types per call and still leaves gaps:

- `byRest` (`src/typing.js`) substitutes a call's args for the rest's run, for a call here only.
- The rest's binding carries a run, `[["%many", "Anything"]]`, though the ticket's decision 1 said a
  rest's binding carries no `ty` and no placeholder for one.
- A remote caller sees `Anything`: `@all = (...ys) -> { return ys }` documents
  `args: ["Anything"], re: ["Anything"]`.
- A rest passed on to a function of fixed params is refused, unlike a held tuple:

  ```brevity
  f = (a Integer, k: Text) -> { return a, k }
  g = (...xs) -> f(xs)          // 'f()' … Got 1 positional
  ...t = (1, k: "a")
  f(t)                          // compiles: t's slots are f's args
  ```

## Want

- **`(...xs)` with no type is a compile error**, an ordinary one asking for its type
  (`...xs List`), in every place a param list stands: a handler, a private function, a lambda, a
  class's function, a constructor. No dedicated diagnostic for the old form beyond that.
- **A destructure's untyped rest stays:** `...t = v`, `a, :k, ...more = two()`, typed by its source.
- **The machinery only a rest param needed goes:** `byRest`, `REST_RUN` on a param's binding and in
  `paramsShape`/`paramTy`, rust `handlers.js`'s `p.rest ? intern([REST_RUN])`, and the rest paths of
  `rustNameTy`, `returnShapes`'s `soleTuple`, validate's rest-read cases. Whatever of `%many` no
  longer has a reader goes with it.
- **Tests:** each untyped rest param in `__tests__/` (about 55, in 11 files: `core_types/structure`,
  `functions/rest_param_whole`, `types/reply_shapes`, `functions/reply_untyped_names`,
  `functions/rest_param_after_param`, …) becomes a compile-error test asserting only that it errors,
  or is removed where its case is the rest param's. A typed rest (`...rest List`) is
  `lists-spread-into-and-gather-from-tuples`' (part 1, gathering), not this ticket's; until it lands
  there is no rest param.
- A note in `notes/` records the rule before this closes, superseding the rest-param lines of
  `tuple-is-no-type-2026-12-23.md` ("A rest param `(...xs)` is a tuple of its caller's args") and
  `list-spread-and-gather-2026-12-23.md` ("An untyped rest is a tuple … A rest param likewise").

## Done when

- `(...xs) -> …` fails to compile in each place above; `front` tests for each.
- `grep -n "byRest\|REST_RUN" src` finds nothing that a rest param reaches.
- `npm run test` green; the reply-shape report no row worse.

## Bears on

- `revisit-a-rest-function-s-type-as-a-run-of-slots` (To Do): with no untyped rest param, a rest
  function's type is a typed rest's. Its question likely goes; the user's to settle.
- The run's other uses, which are no rest's (gap 4 of the review): `as_check`'s `wholeTy` for a
  remote reply of no known type held whole, the DOM document's `data` arg, rust's
  `precomputeGuardedFnCall` temp. Not this ticket's.

## Done

- **The refusal** (`src/parser.js`, the param form): `(...xs)` with no type is `A rest param takes
  its type: '...xs List'`, in every place a param list stands. **A default taken:** a typed rest
  param (`(...xs List)`) is refused too, `A rest param's gathering is not built: '...xs'`. On
  `main` it compiled, but was gathered as a tuple while typed `List`; its gathering is
  `lists-spread-into-and-gather-from-tuples`' part 1. "Until it lands there is no rest param",
  read as written. A destructure's rest is untouched.
- **An `else` clause keeps its rest:** `src/clause_lists.js` writes it as `(...__else)`, so overload
  picking's `sig.rest` (any number of args) stays, and so do the codegen paths that bind a rest's
  args, which only an `else` reaches now. The typer types no slot for it (`paramsShape` skips it).
- **Gone:** `byRest` and its two callers; `REST_RUN` in `paramsShape` and `paramTy`, and in rust
  `handlers.js`' lambda params; `returnShapes`' `soleTuple`; validate's `restOf` (a rest param's
  `[h, ...t] = args`). `rustNameTy` had no rest path left. `%many` keeps its readers, none a rest's
  (gap 4): `REST_RUN` stays in `type_enc.js` for them, its comments no longer a rest's.
- **Gaps the rewritten tests met, fixed:** a held tuple's named slot (`t["k"]`) was untyped (the
  typer typed only a number index), so `x = t["k"]` was refused; and rust bound a tuple's slot,
  typed, from its raw `Value` (`let x: String = …unwrap_or(Value::Null)`, a build error), untyped
  bind or typed. Both on `main` too, with a held tuple.
- **Tests:** `__tests__/front/functions/rest_param.test.js` (each place, a typed rest, and a
  destructure's rest typed by its source). The cases that were the rest param's removed:
  `functions/rest_param_whole`, `functions/rest_param_after_param`, the rest rows of the reply-shape
  matrix (10 and their refusals), `reply_untyped_names`' rest element describe, `clause_lists`'
  `tail`, `type_matching`'s `@import`, `structure`'s pass-through, lambda-rest and runtime-arity
  steps, two `tuple_held` front cases. Those that used a rest only to hold a tuple now hold one by
  `...args = …` from typed params: `structure` (runtime and front), `destructure/discard`,
  `forwarded_reply`'s capture, `front/bind`, `front/core_types/list`, `front/functions/body_arrow`.
  `structure` gains a typed bind of a slot (`x Text = args[1]`). `notes/rest-param-takes-its-type-2026-12-23.md`
  records the rule, superseding the two notes' rest-param lines.
- **Filed:** `js-a-destructure-s-one-slot-rest-isn-t-collapsed` (Exterminate): js replies
  `a, :k, ...more = two(); return more` as `re: [2]`, erlang and rust `re: 2`; on `main` too.

### Probed

| Shape | `main` | branch |
|---|---|---|
| every source the front and js tests compile (6,734; 20,328 outputs on js, erlang, rust) | — | 19,989 identical; 339 now `A rest param …` (every one a rest param); no other code or error changed |
| `(...xs)`: handler, after a param, private fn, lambda, class fn, constructor, overload clause | compiles | refused (js, erlang, rust: parse error) |
| `(...xs List)` | compiles, gathered as a tuple | refused |
| `...t = (1, k: "a")`; `a, :k, ...more = two()` | compiles | compiles, same code |
| held tuple: `t["a"]` replied, bound; `t[1]` replied, bound, typed; in a private fn, a lambda, a capture, a class's fn | refused (`t["a"]` untyped); rust build error on a bind of `t[1]` | js, erlang, rust: each replies its slot, `ty` its own |
| `else` clauses: a file's, a local's, a class's fn's, a handler's; called with 0, 1, 2 args | — | js, erlang, rust: `["zero","other","other"]`, `[5,-1,-1]`, `[6,-1]`, `"zero"`/`"other"` |
| `a, :k, ...more = two(); return more` | js `[2]`, erlang and rust `2` | the same (filed) |
| the reply-shape report (js, erlang, rust, browser) | 4,617 rows | 4,082 rows (the rest rows removed); against `main`, no row worse or better |

Not probed: the browser target beyond the reply-shape report (in the full suite).
