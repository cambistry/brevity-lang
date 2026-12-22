---
created: 2026-12-19
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-ctor-param-s-instance-read-in-a-class-s-lambda-replied-by-return-replies-bracketed
---
# Rust: a constructor param's instance read in a class's lambda, replied by `return g()`, replies bracketed

Follow-up of `erlang-an-instance-s-member-read-through-a-constructor-param-or-in-a-lambda-replies-null`
(accepted 2026-12-19), which tests the two cases apart. Together, on rust, on `main` too:

```brevity
Box = *(start Integer) -> {
  @n *Integer = start
  @get = { @n }
}
K = *(b Box, m Integer) -> {
  @cellL = {
    g = () -> { return b.n }
    return g()
  }
}
k = K(Box(2), 3)
@a = { return k.cellL() }
```

js and erlang `re: 2, ty: 'Integer'`; rust `re: [2], ty: 'Integer'` (a reply collapses). `b.get()`
in the lambda the same. The lambda's tail `g()` (no `return`) and `x Integer = g()` reply `2`.

## Want

- `re: 2` on rust, with a runtime test on every target, `b.n` and `b.get()`.

## Done

- rust (src/codegen/rust/expressions.js `genRustFnReturn`): a value of a function's reply that is
  a call on an instance (`b.n`, `b.get()`) is the instance's reply's one value, as an operand's is
  (`instancePackedReplies`: `BvObject::pack(…).one()`). It held the reply's list, so the lambda's
  Tuple was `[[2]]` and `return g()` replied `[2]`.
- Test, `classes/instance_cell_reads.test.js`: `Held`'s `fl` and `gl` (the ticket's `b.n` and
  `b.get()` in a lambda, `return g()`), and `holder.f()` alone (a class's own instance, the same
  shape), each replied as one value: `re: 2, ty: 'Integer'`. Green on js, erlang, rust and browser;
  the js project green (389 suites).
- The ticket's repro is in the old constructor spelling (`*(start Integer) -> { … }`), which no
  longer parses; the test writes it `(start Integer) -> *{ … }`.

### Probed

Run on js, erlang and rust (a scratch test, then the test itself on `main` 165220cf9 in a scratch
worktree).

| shape | `main` js / erlang / rust | branch, all three |
|---|---|---|
| `g = () -> { return b.n }`, `return g()` (the ticket's) | 2 / 2 / `[2]` | 2 |
| `b.get()` in the lambda | 2 / 2 / `[2]` | 2 |
| the lambda's tail `g()` | 2 / 2 / `[2]` (the ticket said 2) | 2 |
| a class's own instance (`kb`), `return g()` | 2 / 2 / `[2]` | 2 |
| two values, `return held.f(), held.g()` | `[2, 2]`, all | `[2, 2]` |

## Sent back from review (2026-12-20)

`return g()` over `b.n` replies 2 on rust. The fix takes `.one()` of every instance call's reply,
and so breaks one that replies several:

```brevity
Box = (n Integer) -> *{ @pair = { return @n, 3 } }
K = (b Box) -> *{
  @pl = {
    g = () -> { return b.pair() }
    return g()
  }
}
```

rust: main `[[2,3]]` (the ticket's bug), branch `ex: error`; erlang `[2,3]`.

1. `.one()` only where the instance call replies one value; several pass on as the reply.
2. `return b.pair()` in the lambda in `instance_cell_reads.test.js`, `re: [2, 3]`. js errors there,
   main too: fix it or file it and name it.

### Answered (2026-12-22)

1. **`.one()` only of a call replying one value** (src/codegen/rust/expressions.js
   `genRustFnReturn`): a reply's type holding several values (`replyHoldsSeveral`, src/type_enc.js:
   a tuple of more than one, or named ones, a one-slot tuple read as its slot) isn't unpacked. One
   that is all of the reply, an instance's dispatch, passes on whole (`BvObject::pack` of its
   list). The review's `return b.pair()` in the lambda: `[2, 3]` on rust.
2. **js:** a send replying several values, all of the reply, passes its tuple on as a spread does
   (`genReBody`, `BvObject.splat`): `pl` replies `[2, 3]` on js (`ex: error` on `main`). Test
   `@viaCtorLambdaPair`, `re: [2, 3]`, every target.
3. Errors left, `main` too, filed `an-instance-call-replying-several-values-passed-on-as-a-class-s-reply-errors`
   (To Do): a class handler's `return b.pair()` (js, rust), a lambda's tail `b.pair()` (js), a
   named reply in a lambda (js).

Green on js, erlang, rust and browser (`instance_cell_reads`); the js project green (10006). Rebased
onto `main` (af01473c2), clean; squashed to one commit.

#### Probed (2026-12-22)

Run on js, erlang and rust (a scratch test; `main` af01473c2 in a scratch worktree). `Box` has
`@pair = { return @n, 3 }` and `@named = { return a: @n, b: 3 }`; `K = (b Box)`; erlang is right
in every row, on both.

| shape | `main` js / rust | branch js / rust |
|---|---|---|
| `g = () -> { return b.pair() }`, `return g()` (the review's) | error / `[[2, 3]]` | `[2, 3]` / `[2, 3]` |
| `g = () -> { return b.named() }` | error / `[{ a: 2, b: 3 }]` | error / `{ a: 2, b: 3 }`: filed |
| `g = () -> { return b.n }` (the ticket's) | 2 / `[2]` | 2 / 2 |
| a lambda's tail, `g = () -> { b.pair() }` | error / `[2, 3]` | the same: filed |
| a class's handler, `return b.pair()` | error / error | the same: filed |
| a file lambda, `return bx.pair()` | `[5, 3]` / `[5, 3]` | the same |
