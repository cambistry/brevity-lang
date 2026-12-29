---
created: 2026-12-23
---
# Fix: a tail `if` that may fall through replies differently on each target

Found probing `ty-is-the-one-type-field` (2026-12-23). The same on `main` and that branch.

Problem:

```brevity
@tail = (c Boolean) -> {
  if c { return 1 }
}
```

- JS: `tail(false)` replies `re: null, ty: 'null'`; `tail(true)` `re: 1, ty: 'Integer'`.
- Erlang: doesn't compile, "An if block can't hold a Return statement"
  (`src/codegen/erlang/expressions.js` genIfBlockBody).
- Rust: `tail(false)` replies `re: []` with no `ty`.

The front end types the tail by what falls through (src/typing.js `fallThrough`): `Integer | null`
here.

Expect: every target compiles it and replies alike, with a runtime test on every target: `1`, or
`()` on falling through (settled below, 2026-12-28; until then, JS's `null`).

## From `ty-is-the-one-type-field`'s review (2026-12-23)

Expect, as of this review (the `null` is replaced by `()`, below): falling through replies `null`
(`re: null, ty: 'null'`), as JS does. A written reply type must admit it (`Integer?` or
`Integer | null`): with `: Integer` written, a tail `if` that may fall through is refused.

## Settled by `a-body-s-trailing-statement-as-its-value-is-decided-once` (2026-12-28)

Decided by the user (2026-12-28): falling through replies `()`, replacing the `null` above. That
branch makes `@tail` reply `1` or `()` on every target, erlang included, with runtime tests on
every target (`__tests__/functions/void_return.test.js`). It lands with it.

## Closed (2026-12-29)

Right on `main` (65bd5e8d3). Landed with `a-body-s-trailing-statement-as-its-value-is-decided-once`: `tail` replies `1` or `()` on js, erlang and rust, and is refused where its reply type is declared.
