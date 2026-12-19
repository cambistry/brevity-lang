---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-callback-s-reply-is-awaited-in-a-return-if-and-a-lambda-s-value
---
# A callback's reply is awaited in a `return if` and in a lambda's value

From the review of `a-callback-s-reply-is-awaited-wherever-it-s-a-function-s-value` (accepted
2026-12-09 with this follow-up). Probed at runtime, each shape in a script of its own:

```brevity
term R(Integer, f: () -> (Integer))
@retIf = (r R, n Integer) -> { return if (n == 0) 0 else r.f() }
@lam = (r R) -> {
  h = () -> { return r.f() }
  h()
}
```

| Shape | js | erlang | rust |
|---|---|---|---|
| `@retIf`, n = 1 | 5 | 5 | doesn't build: `` `if` and `else` have incompatible types `` |
| `@lam` | `ex: { lam: 'error' }` | compile error | doesn't build (see below) |

- `@retIf` on rust: the `'one'`-marked branch is `BvObject::pack(…).one()`, a `Value`, beside the
  literal's `i64`. The call isn't in `instancePackedReplies`, so `rustBranchValue` (on
  `erlang-a-param-of-an-actor-or-null-receives-null`) doesn't read it either. The tail form
  `if (n == 0) 0 else r.f()` builds.
- `@lam`: `markFunctionValues` (src/type_infer.js) visits a class's functions and stops at a
  `Function` node, so a lambda's last line and its `return` are never marked, though its comment
  says a lambda's body is its own function's. Rust fails `@lam` for another reason too:
  `rust-a-no-param-lambda-with-a-braced-body-called-as-the-tail-is-unbound`.

Want: both reply `re: [5]` after the callback's reply, on every target. A lambda's value is marked
as a function's is (its last line, a `return`, a tail `if`'s branches), and a `return` of an `if`
whose branch is such a call builds on rust. Tests: beside `packed_replies.test.js`'s "through a
reference field of a positional param", every target.

## Rechecked 2026-12-15

Fixed on `main` (7be6f761): its repro gives the wanted result on js, erlang and rust. No test in the suite covers it. `packed_replies.test.js:137` has the tail-if (`if (n == 0) 0 else r.f()`), not `return if`, and no lambda. Wants: `@retIf` (`return if (n == 0) 0 else r.f()`, n 1 and 0) and `@lam` (`h = () -> { return r.f() }; h()`) on a term's callback field.

What remains is test-only. `run-the-reply-shape-report-s-programs-in-the-suite` would cover most of it.

## Done

On `t/a-callback-s-reply-is-awaited-in-a-return-if-and-a-lambda-s-value`, test only: the fix is on
`main` (Rechecked 2026-12-15).

- `classes/packed_replies.test.js`, "through a reference field of a positional param: a branch of
  a returned if, and a lambda local's return": `@retIf` with `n` 1 (the callback's `5`) and 0
  (`0`, no callback); `@lam` (`h = () -> { return r.f() }`, `h()`: the callback's `6`); js, erlang,
  rust, browser.

### Probed

| Shape | `main` (e3078268) | branch |
|---|---|---|
| `return if (n == 0) 0 else r.f()`, n = 1 (ticket) | `5`, all | the same, now tested |
| the same, n = 0 | `0`, all | the same, now tested |
| `h = () -> { return r.f() }`, `h()` (ticket) | the callback's reply, all | the same, now tested |
