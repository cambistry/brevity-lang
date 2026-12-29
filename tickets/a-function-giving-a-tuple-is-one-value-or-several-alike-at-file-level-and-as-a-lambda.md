---
created: 2026-12-28
---
# Fix: a function giving a tuple is several values at file level, and one value as a lambda

From the review of `a-tuple-is-refused-as-a-slot-s-value`.

Problem: `madeTuple` (src/validate.js) counts a call as giving one value, a tuple, when every value
its function gives is a tuple written out. It reads a lambda's `() -> (3, 4)` so, but not a
file-level function's `() -> (1, 2)`. The comments say what happens today:

```brevity
mk = () -> (1, 2)
f = (x: Anything) -> x
@file = { return v: mk() }       // 'mk()' replies 2 values, and this takes one value
@lam = {
  g = () -> (3, 4)
  return v: g()                  // Slot 'v' holds a tuple, (Integer, Integer): …
}
@fileBound = {
  t = mk()                       // 'mk()' replies 2 values, and a bind takes one
  return t
}
@lamBound = {
  g = () -> (3, 4)
  t = g()                        // binds the tuple
  return t
}
```

Both are refused in a slot, by different messages; in a bind, one is refused and the other binds.
On `main` too (the bind).

## Work

Expect:
- One reading for both: a function whose value is a tuple written out gives that one tuple, or
  several values, the same at file level, in a class and as a lambda (notes/tuple-is-no-type-2026-12-23.md,
  notes/tuples-don-t-nest-2026-12-24.md decide which).
- The slot's message and the bind's the same for both.
- `front` cases for each shape above.

## Closed (2026-12-29)

Right on `main` (65bd5e8d3). A file-level function, a class's and a lambda are read alike, as giving several values: each is refused in a slot and in a bind, in the same words.
