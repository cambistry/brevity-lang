---
created: 2026-12-19
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-local-function-s-call-and-an-unbraced-lambda-s-call-aren-t-checked-against-their-params
---
# Fix: a local function's call, and a call that is an unbraced lambda's body, aren't checked against their params

Found working `a-lambda-passed-as-an-arg-is-not-checked-against-its-param` (2026-12-19).

Problem: both compile on `main` on js, erlang and rust, a Text passed for an Integer:

```brevity
@r = {
  apply = (n Integer) -> n
  return apply("x")
}
```

```brevity
apply = (n Integer) -> n
@r = {
  g = () -> apply("x")
  return g()
}
```

Neither call reaches `checkClauseTypes` (src/validate.js). The same call in a braced lambda
(`g = () -> { y Integer = apply("x"); return y }`) is refused: `'apply()' positional arg 1:
'Text' is not assignable to 'Integer'`.

Expect: every call's args checked against its params, lambda args included, wherever the call stands;
both calls above are refused.

## Done

- src/validate.js `validateBody`: a body's own functions join the calls it checks
  (`localFunctionSigs`), a local function hiding the file's of its name, and a param or a local
  value of the name hiding it too. A local function's call is checked by arity and by its args'
  types, as a file function's is.
- A local function written as an expression (`g = () -> apply("x")`) is validated as a body of
  its one value (`lambdaBody`, moved to module level from the overload checks that had it), as a
  braced one is.
- A rest param takes the named args no param names (`clauseAccepts`): a positional rest too,
  where no named rest is written, as from a message. The local `w = (...a) -> a["k"]` of
  `core_types/structure.test.js` is called `w(1, k: "n")`; checked, it was refused as the file's
  `passOn(1, k: "y")` is. That is what `a-private-function-s-rest-param-refuses-named-args` expects,
  done here with its runtime test.
- Tests: `functions/arguments.test.js` (a local function's call refused by type and by arity; a
  lambda's value; a local's call in a lambda's value; a param of the name taken) and
  `functions/rest_param_whole.test.js` (`allOf(1, k: "y")` replying `[1, { k: 'y' }]`, typed
  `['Integer', { k: 'Text' }]`). Green on js, erlang, rust and browser; the js project green (389
  suites).

### Probed

Compiled on js, erlang and rust, alike on each (`main` 165220cf9, the branch); the rest row run on
each.

| shape | `main` | branch |
|---|---|---|
| a local `apply = (n Integer) -> n`, `apply("x")` (the ticket's) | compiles | refused |
| `g = () -> apply("x")`, a file `apply` (the ticket's) | compiles | refused |
| the same, `apply` local | compiles | refused |
| a local's `apply(1, 2)` | compiles | refused, by arity |
| braced `g = () -> { y Integer = apply("x"); … }` | refused | refused |
| a local's `apply(3)`; `g = () -> apply(2)` | ok | ok |
| a param `(apply Text)` beside a file `apply` | ok | ok |
| a file `allOf = (...ys)`, `allOf(1, k: "y")` | refused | `[1, { k: 'y' }]` on each |
| a local `w = (...a) -> a["k"]`, `w(1, k: "n")` | `"n"` | `"n"` |

## Sent back from review (2026-12-20)

The ticket's ask is done (a local function's call and an expression lambda's call are checked).
But `clauseAccepts` now lets any positional rest take named args, a rest after a param included:

```brevity
after = (n Integer, ...xs) -> xs
@go = { after(1, k: "y") }
```

`main` refuses it, as it should; the branch wrongly replies `{k: "y"}` on every target. What a rest
after a param holds is the open question of `a-rest-param-after-another-param` (Exterminate), not
this ticket's. `a-private-function-s-rest-param-refuses-named-args` (Accepted) takes a lone rest
only (`sigPosRest && sigPos.length === 0 && sigNamed.length === 0`) and edits the same
`clauseAccepts` line and `rest_param_whole.test.js` script.

1. Narrow the rest change to a lone rest; `after(1, k: "y")` stays refused.
2. Rebase onto `a-private-function-s-rest-param-refuses-named-args` once it lands: one
   `clauseAccepts` change, one set of rest tests (`viaFnNamed` folded into its steps).
3. Optional: a call to a local function is checked against the bind in force where it's written.
   With `apply = (n Integer) -> n`, `a Integer = apply(1)`, then `apply = (s Text) -> s`, the branch
   refuses the correct `apply(1)`. (The rebind itself should be refused: a function name is
   never bound again, 2026-12-19.)

## Closed (2026-12-29)

Merged into `a-call-s-args-are-checked-in-only-some-places`. Its branch `t/a-local-function-s-call-and-an-unbraced-lambda-s-call-aren-t-checked-against-their-params` is kept until
that ticket lands: don't delete it.
