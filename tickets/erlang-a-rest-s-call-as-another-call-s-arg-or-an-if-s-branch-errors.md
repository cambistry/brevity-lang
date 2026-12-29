---
created: 2026-12-20
---
# Fix: Erlang: a rest's call as another call's arg or an `if`'s branch errors

Problem: on `main`:

```brevity
allOf = (...ys) -> { return ys }
outer = (...zs) -> { return zs }

@nested = (x Integer) -> outer(allOf(x, "y"))
@branch = (x Integer, on Boolean) -> {
  v = if (on) allOf(x, "y") else allOf(0, "n")
  return v
}
```

js replies `[5, "y"]` to both; erlang `ex: "the destructure got 2 values for 1"` (`nested`) and
`ex: error` (`branch`).

Expect: js's replies on every target, tested.

## Closed (2026-12-29)

Every program here is a compile error: a rest param takes its type, and no rest param compiles until gathering is built (notes/rest-param-takes-its-type-2026-12-23.md). What a rest holds, and its tests on every target, are `lists-spread-into-and-gather-from-tuples`'s.
