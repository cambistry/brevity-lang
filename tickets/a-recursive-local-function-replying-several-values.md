---
created: 2026-12-08
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-recursive-local-function-replying-several-values
---
# Fix: a recursive local function replying several values fails on rust and erlang

Follow-up of `rust-a-recursive-local-function-s-destructure-has-no-generation`.

Problem:

```brevity
@several = (n Integer) -> {
  span = (k Integer) -> {
    if k <= 1 { return (1, 1) }
    lo, hi = span(k - 1)
    return (lo, hi + k)
  }
  x, y = span(n)
  return (x, y)
}
```

Js replies `re: [1, 10]` for `several(4)`, which is right. Rust doesn't build (`cannot find value
lo`, `hi`: the destructure of the function's own call, after an early return, binds nothing). Erlang
never starts (the harness's 60 s wait for the actor's ready).

Expect: it runs on rust and erlang as on js. Tests: the case above on every target.

## Reply-shape rows

Its cases are rows of the reply-shape matrix (`__tests__/types/reply_shapes.js`, `npm run report:shapes`), by name:
- `a recursive local function replying several values`

## Done

- A local function that calls itself is a lambda arm of its own (its calls through its value). Its
  arm made every bind before the guards it starts with, so a recursive call among the binds ran
  before the guard could end it: erlang recursed for ever (the actor never ready), rust too.
  - erlang (src/codegen/erlang/program.js, a lambda's arm): binds after a leading guard are made
    in its `false` branch, as a handler's are (`hasLeadingGuard`).
  - rust (src/codegen/rust/handlers.js `genRustLambdaArms`): the guards a body starts with are
    generated before its binds.
- rust (src/codegen/rust/statements.js, a destructure of a call): a function that calls itself,
  or takes a rest, isn't inlined into the destructure, as a typed bind's call isn't
  (`handleTypedAssign_FunctionCallExpr`); it's called through its value. Inlined, the destructure
  of `span(k - 1)` in `span` inlined `span` again without end (codegen's stack overflow).
- Test, `functions/recursion.test.js` ("a recursive local function past a guard"): the ticket's
  `@several` (`[1, 10]`) and `@one`, a bound call (`24`). Green on js, erlang, rust and browser,
  with the lambda, local function and inlined-body tests; the js project green (389 suites).

### Probed

Run on js, erlang and rust (a scratch test; `main` 165220cf9 in a scratch worktree).

| shape | `main` js / erlang / rust | branch, all three |
|---|---|---|
| `@several`, `lo, hi = span(k - 1)` past a guard (the ticket's) | `[1, 10]` / no ready (60 s) / codegen overflow | `[1, 10]` |
| `@one`, `r Integer = fact(k - 1)` past a guard | 24 / — / no reply | 24 |
| the same in a class's handler, `K().f(4)` | 24 / no ready / no reply | 24 |
| two guards, then the call | 24, all | 24 |
| a bind before the guard (`m = k - 1`), the call after it | 24, all | 24 |

Not changed: a guard after a bind of a recursive call (`r = fact(k - 1)` first) recurses on every
target, as the program says.

## Sent back from review (2026-12-20)

`span`'s recursion runs on every target (`[1, 10]`). One regression, erlang:

```brevity
@gbg = (n Integer) -> {
  f = (k Integer) -> {
    if k <= 0 { return 0 }
    m Integer = k - 1
    if m == 0 { return 100 }
    return m
  }
  v Integer = f(n)
  return v
}
```

`main` rightly replies 0 / 100 / 4 (n = 0 / 1 / 5) on every target; the branch's erlang doesn't
build (`variable 'M__1' is unbound`). With `body[0]` a guard, every bind moves into the chain's
final branch, after the later guards that read it. Rust places binds after the leading guards and is
right.

1. erlang: each bind before the guard after it (as rust does, or by statement index as a handler's
   `hasLeadingGuard` path).
2. The guard–bind–guard shape, recursive and not, in `recursion.test.js`, every target.

## Closed (2026-12-29)

Fixed on `main` (6e6837d42): `several(4)` replies `[1, 10]` on js, erlang and rust, a bound recursive call past a guard `24`, and the
send-back's guard, bind, guard shape `0`, `100`, `4`. Landed as ae2b71d6e (what follows a guard runs only past
it) and 6e6837d42 (rust), tested in `__tests__/functions/recursion.test.js` and `guard_order.test.js`.
