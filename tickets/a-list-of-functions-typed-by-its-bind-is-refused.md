---
created: 2026-12-23
---
# Fix: a List of functions typed by its bind is refused

Found working `the-front-end-types-once` (2026-12-23). The same on `main` (e893c01dd).

Problem:

```brevity
larger = (a Integer, b Integer) -> a > b
@g = {
  fs List[(Integer, Integer) -> (Boolean)] = [&larger]
  return fs
}
```

is refused: "function signature mismatch: expected List[(Integer, Integer) -> (Boolean)], got a
List, which isn't a function (line 2)". The same list bound untyped (`fs = [&larger]`) compiles,
and `List.map(fs, (f) -> List.sort([2, 6], &f))` sorts by it. The written type is a List of
functions, and the message reads it as a function type.

Expect: it compiles and replies the List, a runtime test on every target.

## Closed (2026-12-29)

Right on `main` (65bd5e8d3). The typed bind compiles and replies the List on js, erlang and rust.
