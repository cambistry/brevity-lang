---
created: 2026-12-23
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
