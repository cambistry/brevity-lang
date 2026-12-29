---
created: 2026-12-28
---
# Fix: a lambda's reply of a held tuple loses its value at its tail and through another lambda

From the review of `the-lowered-tree-carries-each-slot-s-wire-tag`; on `main` too.

Problem: a lambda replying a tuple it holds whole loses the tuple's values on erlang and rust: at
its tail value, and when another lambda forwards its reply. The `ty` is right on every target.

```brevity
two = () -> { return 1, k: "a" }
@tail = (n Integer) -> {
  f = (m Integer) -> {
    ...t = two()
    if (m > 0) { return t }
    t
  }
  return f(n)
}
@twice = {
  f = () -> {
    g = () -> {
      ...t = two()
      return t
    }
    return g()
  }
  return f()
}
```

| Shape | js | erlang | rust |
|---|---|---|---|
| `tail` with `0` (the tail value `t`) | `re: [1, {k: 'a'}]` | `re: '#<:>'` | `re: []` |
| `twice` | `re: [1, {k: 'a'}]` | right | `re: []` |

Each with `ty: ['Integer', {k: 'Text'}]`. Js is right; erlang's `'#<:>'` and rust's `[]` are wrong.

## Work

Expect:
- erlang and rust reply the held tuple's values: `re: [1, {k: 'a'}]` for both shapes.
- Steps in `__tests__/core_types/tuple_wire_tag.test.js`, every target: the tail value, a lambda
  forwarding another's reply, and a class's function doing either.

## Closed (2026-12-29)

Merged into `rust-a-local-function-s-reply-is-lost-or-doesn-t-build`.
