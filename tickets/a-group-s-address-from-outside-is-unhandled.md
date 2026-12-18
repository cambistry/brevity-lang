---
created: 2026-12-18
---
# An overload's address, sent to from outside, is unhandled

Found working `an-overload-that-reads-its-function-s-names-is-no-value`; the same on `main`
(2bfac507).

```brevity
@rep = {
  g = ((x Integer) -> x - 1, else -> -1)
  return &g
}
```

`rep` replies `#<:rep:@0>`; a request to it (`to: ':rep:@0'`, `op: { '@0': 7 }`) is
`ex: { '~__clauses0': 'unhandled' }` on js and erlang, `ex: { '@0': 'unhandled' }` on rust: the
address names the lifted overload, a private function, which a message from outside never reaches.
A lambda's address answers the same request (`functions/lambda_value.test.js`).

Want: an overload's address answers as a lambda's does, with a test on every target.
