---
created: 2026-12-20
---
# Fix: a rest tuple bound to an Anything name fails on erlang and rust

Problem:

```brevity
allOf = (...ys) -> { return ys }

@typedPos = (n Integer) -> {
  v Anything = allOf(n, "y")
  return v
}
```

js replies `[3, "y"]`, which is right; erlang replies `ex: 'v': the destructure got 2 values for 1`;
rust doesn't build (E0308, `expected Value, found BvObject` at `BvObject::tagged(&_re, …)`). With
named args (once a lone rest takes them), erlang replies `3`. All on `main`. The untyped bind is
`js-a-private-function-s-rest-tuple-bound-to-a-name-goes-out-as-its-pack`.

Expect: `[3, "y"]` (tagged by its shape) on every target.

## Closed (2026-12-29)

Every program here is a compile error: a rest param takes its type, and no rest param compiles until gathering is built (notes/rest-param-takes-its-type-2026-12-23.md). What a rest holds, and its tests on every target, are `lists-spread-into-and-gather-from-tuples`'s.
