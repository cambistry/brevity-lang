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
