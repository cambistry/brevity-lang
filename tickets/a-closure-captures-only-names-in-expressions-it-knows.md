---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/c2feeba9095df8f5c0440676ad9a27769626ef15
---
# Fix: a closure captures only the names in expressions its walker knows

Found in `ref-params-hold-an-address`, which it blocks. On js (and erlang), a local function
that reads a handler's param inside string interpolation fails:

```brevity
@f = (v Text) {
  g = (x Text) -> "#{x}#{v}"
  r Text = g("x")
  return r
}
```

js makes `g` an addressed arm, and `collectFreeVars` (`src/codegen/javascript/expressions.js`)
decides what it captures (`#_cap__lambda_N_v`). It walks a hand-kept list of expression kinds,
and `InterpolatedString` isn't one, so `v` isn't captured; nor is an index's key (`xs[i]`, only
the object is walked), and any kind not listed. Erlang fails the same case (not yet looked at);
rust passes.

Want: a closure captures every name it reads, whatever expression holds it, on every target,
with a test (interpolation, an index's key, a unary operand).
