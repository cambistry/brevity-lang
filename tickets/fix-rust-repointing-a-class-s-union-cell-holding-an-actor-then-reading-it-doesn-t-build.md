---
created: 2026-12-30
branch: t/fix-rust-repointing-a-class-s-union-cell-holding-an-actor-then-reading-it-doesn-t-build
---
# Fix: rust: repointing a class's union cell holding an actor, then reading it, doesn't build

From the review of `a-held-actor-isn-t-asked-for-the-type-wanted` (2026-12-30). On `main` (748ed2e87) and
`t/a-held-actor-is-reached-wherever-it-is-held` alike.

Problem:

```brevity
One = () -> *{
  as Text = () -> "one"
  as Integer = () -> 1
}
K = () -> *{
  u *One | Text = One()
  @written! = {
    *u <- "two"
    w Text = u
    return w
  }
}
k = K()
@written! = { return k.written!() }
```

```
→ { id: '1', op: 'written!', fr: 'c' }
js, erlang  ← { id: '1', re: 'two', ty: 'Text', to: 'c' }                 (the branch; on main js's $as went out, to: 'two')
rust        doesn't build: error[E0308]: mismatched types                 (main: E0425, E0308)
```

Expect: rust builds it and replies `'two'`, as js and erlang do.

Tests: a runtime test, every target, in `__tests__/types/held_actor_as.test.js`.

## Done

Commit d327cc278 on `t/fix-rust-repointing-a-class-s-union-cell-holding-an-actor-then-reading-it-doesn-t-build`.

- **Cause:** src/codegen/rust/statements.js stored a pointer's value (a `RefDecl` with `pointer`, and a repointing `SetStatement`) as `let _pv: Value = <expr>`, the expression's native form. An instance's is a Value; a union member's value (`"two"`) is a `&str`.
- **Fix:** `pointerValue` wraps it as any cell's value is (`toJsonValue`, `forceJsonWrap`, by the value's type): an address passes as it is.
- **A second bug, found by the test, fixed here:** with K's cell named `v`, the script's `@valueAnything = (v Anything)` asked its Text value as an actor (js sent `` to `"x"`), on every target. src/as_check.js collects the names holding actors (`actorish`, `localChildren`) from every actor, and a function's body binds shadowed them, but its params didn't. A function's params and a lambda's (`inLambda`) now shadow them. Front end, one rule.
- **Filed:** `fix-rust-a-lambda-s-param-is-typed-as-another-function-s-param-of-its-name` (Exterminate), found writing the lambda case: on `main`, rust types a lambda's `x Anything` as another function's `x Integer`. The test's lambda case takes `k` to stay clear of it.
- **Test:** `__tests__/types/held_actor_as.test.js`: K's `@written!` (the ticket's), `@fromLocal!` (a Text local), `@number!` (`v *One | Integer`, `*v <- 4`), `@back!` (to a value, then an instance again); `@lambdaAnything`, a lambda's `v Anything` param beside K's `v`.

### Probed

| Case | js | erlang | rust (main) | rust (branch) | browser |
|---|---|---|---|---|---|
| `written!` | 'two' | 'two' | E0308 | 'two' | (test) |
| `fromLocal!`, `number!`, `back!` | 'three', 4, 'one' | same | not probed | same | (test) |
| `valueAnything('x')` with K's `v` | `` sent to "x" → as Integer: got Text | (test) | (test) | (test) | (test) |
| `lambdaAnything(2)` with K's `v` | error → 3 | (test) | (test) | (test) | (test) |
| `held_actor_as\|pointer\|as_check\|typed_bind`, 4 targets; front; js; rust `classes/\|types/` | 76, 6048, 5137, 2376 passed, shuffled | | | | |
