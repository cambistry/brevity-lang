---
created: 2026-12-09
---
# Fix: narrowing anything to a type its value isn't replies a wrong tag on js and erlang

Found working `erlang-an-untyped-bind-of-an-anything-param-sends-it-as` (2026-12-09).

Problem:

```brevity
@narrowBad = (an Anything) -> {
  v Text = an
  return v
}
@r = { return @narrowBad(1) }
```

js and erlang bind `1` and reply it tagged `Text`, a value its tag says it isn't; rust refuses it
(`bv_as`, an `ex`).

Expect: not decided, but the three targets should agree. Nothing says which is right: an `as` that
fails (notes on `as`), or a typed bind of anything checked as it's made. Decide, then make the three
agree, with a test on every target.

## Closed (2026-12-29)

Right on `main` (65bd5e8d3). The three targets agree: the bind is checked as it is made, and `narrowBad(1)` replies `ex: 'as Text: got Integer'` on js, erlang and rust.
