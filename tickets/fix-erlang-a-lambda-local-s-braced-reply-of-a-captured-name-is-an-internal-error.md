---
created: 2026-12-09
---
# Fix: erlang: a lambda local's braced reply of a captured name is an internal error

Follow-up of `no-type-is-a-compile-error-everywhere`, from its fourth review (2026-12-09). Landed
with it, known.

Problem: a lambda local whose braced body returns a name from around it, then called, doesn't
compile on erlang: "internal: a reply's value reached erlang codegen with no type". js and rust
compile each; before that ticket landed, erlang did too.

```brevity
@f = (n Integer) -> {
  p = () -> { return n }
  return p()
}
```

| Shape | erlang |
|---|---|
| the above | the internal error |
| `p = () -> { return n, n }` | the same |
| a captured local (`n Integer = 3`), or a `Text` param | the same |
| inside a class's function (`Box = *(n Integer) -> { @get = {…} }`) | the same |
| `v Integer = p()`, `return r: p()`, `{ p() }` | the same |
| `p = () -> { return pair() }` then `return p()` (`pair` an own function of two values) | the same |
| `p = () -> n` (unbraced) | compiles |
| `p = () -> { return @c }` (a cell) | compiles |
| `p = (m Integer) -> { return m, m }` (its own param) | compiles |

Compiled only (2026-12-09); none was run.

Expected: each row compiles on erlang and replies as on js, with its `ty`.

Done when: runtime tests, every target: a captured param, a captured local, two values, and a
lambda forwarding `pair()`. `forwarded_reply.test.js`'s `@local` returns literals, which is why the
suite missed it.
