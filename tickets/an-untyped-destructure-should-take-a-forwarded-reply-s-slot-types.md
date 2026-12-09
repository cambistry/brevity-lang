---
created: 2026-12-09
---
# An untyped destructure should take a forwarded reply's slot types

Follow-up of `no-type-is-a-compile-error-everywhere`, from its fourth review (2026-12-09). Beside
`the-checks-meet-no-unknown-type`.

Today: a destructure's arity follows a reply that forwards one call; its untyped slots' types
don't.

```brevity
pair = () -> { return 1, 2 }
g = () -> { return pair() }
@f = {
  x, y = pair()                 \ compiles
  x, y = g()                    \ "'x' needs a type: nothing gives its slot one. Write it: 'x T'"
  x Integer, y Integer = g()    \ compiles
}
```

The same for `g = () -> { pair() }` and a public `@g`. Compiled on js, erlang and rust
(2026-12-09).

Want: `x, y = g()` types `x` and `y` as `pair`'s slots, as `x, y = pair()` does. Runtime tests on
every target.
