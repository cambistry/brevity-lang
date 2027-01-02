---
created: 2026-12-30
branch: t/fix-erlang-a-call-on-a-self-carried-out-of-a-lambda-fails
---
# Fix: erlang: a call on a self carried out of a lambda in a class's function fails

From the review of `fix-a-self-slot-in-a-reply-is-typed-actor-not-its-class` (2026-12-30). On `main`
(748ed2e87) it was refused at compile (`'a' is Actor`); on `t/a-held-actor-is-reached-wherever-it-is-held` it
compiles, and erlang fails as it runs. The coerced form (`(a as Box).get()`) failed on erlang on `main`.

Problem:

```brevity
Box = () -> *{
  @pair = {
    g = () -> (self, 5)
    return ...g()
  }
  @get = { return 7 }
}
@viaLambda = {
  b = Box()
  (a, k) = b.pair()
  v Integer = a.get()
  return v + k
}
```

```
→ { id: '1', op: 'viaLambda', fr: 'c' }
js      ← { id: '1', re: 12, ty: 'Integer', to: 'c' }
erlang  ← { id: '1', ex: { viaLambda: 'error' }, to: 'c' }
rust    ← { id: '1', re: 12, ty: 'Integer', to: 'c' }
```

Expect: erlang replies 12.

Tests: a runtime test, every target, beside `classes/public_class.test.js`'s `@localPair`.

## Done

Commit 522773bf0 on `t/fix-erlang-a-call-on-a-self-carried-out-of-a-lambda-fails`.

- **Cause:** an instance's reply goes to its parent through `bv_run_dispatch_` (src/codegen/erlang/program.js), which swaps its `#<:>` for the instance's pid (`bv_swap_self_`, preambles.js). A reply forwarded whole (`return ...g()`) is held packed, `{Pos, Named}`, as erlang holds a Tuple until it leaves (`bv_splat_reply_`). `bv_swap_self_` walked lists and maps but not that pair, so the caller got `#<:>` and sent `get` to itself. A direct `return (self, 5)` is a list, and was swapped.
- **Fix:** `bv_swap_self_` swaps inside a packed tuple's positional and named values.
- The coerced form, `(a as Box).get()`, is the same path, and is fixed with it.
- **Tests:** `classes/public_class.test.js`: Box gains `@lambdaPair`, and `@viaLambda` and `@coerced` reply 12 (every target).

### Probed

| Case | js | erlang | rust |
|---|---|---|---|
| `@viaLambda`, main | 12 | error | 12 |
| `@viaLambda`, `@coerced`, direct `(self, 6)`, branch | 12, 12, 13 | same | same |
| `classes/public_class`, 4 targets; erlang project | 380, 5137 passed, shuffled | | |
