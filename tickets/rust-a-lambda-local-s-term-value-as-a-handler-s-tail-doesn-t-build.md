---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-lambda-local-s-term-value-as-a-handler-s-tail-doesn-t-build
---
# rust: a lambda local's term value as a handler's tail doesn't build

Found probing `js-a-term-value-as-a-function-s-value-replies-its-in-memory-form`. On `main`
(edd1ede8) and on that branch.

```brevity
term Q(Integer, n: Integer)
@go = {
  h = () -> { Q(0, n: 1) }
  h()
}
```

rust: cargo `error[E0425]: cannot find value 'h' in this scope`. js (on that branch) and erlang
reply `re: [0, { n: 1 }]`, `ty: ':Q'`.

Want: it builds and replies so on rust. Tests: runtime, every target.

## Reply-shape rows

Its cases are rows of the reply-shape matrix (`__tests__/types/reply_shapes.js`, `npm run report:shapes`), by name:
- `a lambda local's term value`

## Rechecked 2026-12-15

Fixed on `main` (7be6f761): its repro gives the wanted result on js, erlang and rust. No test in the suite covers it. `term_value_replies.test.js:25` tests a file-level private function, not a handler's lambda local. Wants: `h = () -> { Q(0, n: 1) }` then `h()` as a handler's tail, replying `re: [0, { n: 1 }], ty: ':Q'`.

What remains is test-only. `run-the-reply-shape-report-s-programs-in-the-suite` would cover most of it.

## Done

On `t/rust-a-lambda-local-s-term-value-as-a-handler-s-tail-doesn-t-build`, test only: the fix is on
`main` (Rechecked 2026-12-15).

- `types/term_value_replies.test.js`, "a handler's lambda local's, braced and not, as the handler's
  last line": `h = () -> { Q(0, n: 1) }`, `h()`, and `g = () -> Q(0, n: 1)`, `g()`, each
  `re: [0, { n: 1 }], ty: ':Q'`; js, erlang, rust, browser.

### Probed

| Shape | `main` (e3078268) | branch |
|---|---|---|
| `h = () -> { Q(0, n: 1) }`, `h()` (ticket) | `[0, { n: 1 }]`, `:Q`, all | the same, now tested |
| `g = () -> Q(0, n: 1)`, `g()` | the same | the same, now tested |
