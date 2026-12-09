---
created: 2026-12-08
---
# js: a term value as a function's value replies its in-memory form

Found on `a-function-field-built-here-holds-the-function-not-its-address`.

```brevity
term Q(Integer, n: Integer)
@tail = { Q(0, n: 1) }
@bound = {
  q = Q(0, n: 1)
  q
}
@ret = { return Q(0, n: 1) }
```

`@ret` replies the wire form on every target: `re: [[0, { n: 1 }]]`, `ty: [':Q']`. On js, `@tail`
and `@bound` reply `re: [{ __type: ':Q', 0: 0, n: 1 }]`, the value as it's held. Erlang and rust
reply the wire form for all three.

Want: on js, a function's value that is a term value goes out in its wire form, as a `return` of
it does. Tests: the three above on every target.
