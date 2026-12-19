---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-named-term-reply-forwarded-from-an-instance-s-guard-goes-out-held
---
# A named term reply forwarded from an instance's guard goes out held

Found probing `js-a-term-value-as-a-function-s-value-replies-its-in-memory-form`. On `main`
(edd1ede8) and on that branch, every target.

```brevity
term Q(Integer, n: Integer)
Maker = *{
  mq = () -> q: Q(2, n: 3)
  @guard = (b Boolean) -> {
    if b { return mq() }
    return q: Q(0, n: 0)
  }
}
m = Maker()
@go = { m.guard(true) }
```

Wanted `re: [{ q: [2, { n: 3 }] }]`, `ty: [{ q: ':Q' }]`. js, erlang and rust reply `q` as the
value is held: `{ __type: ':Q', 0: 2, n: 3 }`.

The same at file level (`mk = () -> q: Q(2, n: 3)`, `@g = (b Boolean) -> { if b { return mk() } … }`)
and `@go = { m.make() }` of a class's `@make = () -> q: Q(2, n: 3)` are right on that branch: it's
the instance's function forwarding its own call from a guard, then forwarded again.

Want: wire form on every target. Tests: the case above, runtime, every target.

## Reply-shape rows

Its cases are rows of the reply-shape matrix (`__tests__/types/reply_shapes.js`, `npm run report:shapes`), by name:
- `program: a named term reply forwarded from an instance's guard`

## Rechecked 2026-12-15

Fixed on `main` (7be6f761): its repro gives the wanted result on js, erlang and rust. No test in the suite covers it. `term_value_replies.test.js:80` covers the file-level forms. Wants: an instance's own function forwarding its own call from a guard (`Maker`'s `@guard` with `if b { return mq() }`, called as `m.guard(true)`), replying `re: { q: [2, { n: 3 }] }, ty: { q: ':Q' }`.

What remains is test-only. `run-the-reply-shape-report-s-programs-in-the-suite` would cover most of it.

## Done

On `t/a-named-term-reply-forwarded-from-an-instance-s-guard-goes-out-held`, test only: the fix is
on `main` (Rechecked 2026-12-15).

- `types/term_value_replies.test.js`, the named describe: `Maker`'s `@guard` forwarding its own
  `mq()` from a guard, called as `m.guard(b)`: `true` replies `{ q: [2, { n: 3 }] }`, `false`
  `{ q: [0, { n: 0 }] }`, each `ty: { q: ':Q' }`; js, erlang, rust, browser. (It edits the file
  `rust-a-lambda-local-s-term-value-as-a-handler-s-tail-doesn-t-build` edits too, in another
  describe: the second to land merges.)

### Probed

| Shape | `main` (e3078268) | branch |
|---|---|---|
| `m.guard(true)` (ticket) | `{ q: [2, { n: 3 }] }`, `{ q: ':Q' }`, all | the same, now tested |
| `m.guard(false)` | `{ q: [0, { n: 0 }] }`, all | the same, now tested |
