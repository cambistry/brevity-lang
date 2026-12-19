---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-no-param-lambda-with-a-braced-body-called-as-the-tail-is-unbound
---
# Rust: a lambda of no params with a braced body, called as the tail, is unbound

Found in the review of `a-callback-s-reply-is-awaited-wherever-it-s-a-function-s-value`.

```brevity
@lamPlain = (n Integer) -> {
  h = () -> { return n + 1 }
  h()
}
```

Js and erlang reply `re: [5]` for `[[4], 'lamPlain']`. Rust doesn't build, on `main` too:
`` cannot find value `h` in this scope `` at
`self.call_fn_at(self.bv_scope_of(":lamPlain"), &h, …)`: the call reads a local the lambda was
never bound to. `rust-a-lambda-called-as-a-handler-s-tail-is-unbound` (Done) fixed
`f = (j Integer) -> j * 2` then `f(n)`; this form, no params and a braced body, isn't covered.

Want: it builds and replies 5. Probe the neighbours: one param with a braced body, no params with an
expression body, a `return h()`. Tests: the case on every target.

## Note (2026-12-09)

From the review of `js-a-term-value-as-a-function-s-value-replies-its-in-memory-form`: the
expression-bodied neighbour fails the same way on `main` 94caf540.

```brevity
term Q(Integer, n: Integer)
@lambdaLocal = {
  g = () -> Q(0, n: 1)
  g()
}
```

Rust: `` cannot find value `g` in this scope `` at
`self.call_fn_at(self.bv_scope_of(":lambdaLocal"), &g, …)`. Js and erlang weren't run for it
alone.


## Reply-shape rows

Its cases are rows of the reply-shape matrix (`__tests__/types/reply_shapes.js`, `npm run report:shapes`), by name:
- `a call of a braced lambda of no params`

## Rechecked 2026-12-15

Fixed on `main` (7be6f761): its repro gives the wanted result on js, erlang and rust. No test in the suite covers it in full. Covered: `q = () -> 4` then `q()` (`lambda_tail_call.test.js:20`), `return p()` of a braced lambda (`lambda_captures_per_call.test.js:75`). Wants: its own shape, `h = () -> { return n + 1 }` then `h()` as the tail; `g = () -> Q(0, n: 1)` then `g()`; one param with a braced body called as the tail.

What remains is test-only. `run-the-reply-shape-report-s-programs-in-the-suite` would cover most of it.

## Done

On `t/rust-a-no-param-lambda-with-a-braced-body-called-as-the-tail-is-unbound`, test only: the fix
is on `main` (Rechecked 2026-12-15).

- `functions/lambda_tail_call.test.js`, "braced, of no params and capturing a param; replying a
  term; braced, of one param": `h = () -> { return n + 1 }`, `h()` (`5`); `g = () -> Q(0, n: 1)`,
  `g()` (`[0, { n: 1 }]`, `:Q`); `h = (j Integer) -> { return j + n }`, `h(2)` (`6`); js, erlang,
  rust, browser.

### Probed

| Shape | `main` (e3078268) | branch |
|---|---|---|
| `h = () -> { return n + 1 }`, `h()` (ticket) | `5`, all | the same, now tested |
| `g = () -> Q(0, n: 1)`, `g()` | `[0, { n: 1 }]`, all | the same, now tested |
| `h = (j Integer) -> { return j + n }`, `h(2)` | `6`, all | the same, now tested |
