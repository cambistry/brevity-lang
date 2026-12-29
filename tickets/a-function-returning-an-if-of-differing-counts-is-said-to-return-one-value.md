---
created: 2026-12-24
---
# Fix: a function returning an `if` of differing counts is said to return one value

From `a-destructure-of-an-if-of-calls-of-several-values-fails-at-run-time`'s probe (2026-12-24); on `main` too.

Problem:

```brevity
pair = () -> { return 1, 2 }
tri = () -> { return 3, 4, 5 }
pt = (m Integer) -> { return if (m == 0) pair() else tri() }
@go = (m Integer) -> {
  x, y = pt(m)
  return x + y
}
```

This is refused, rightly, but with the wrong count: `Arity mismatch: 'pt()' returns 1 positional
value, and this destructure takes 2`. It returns 2 or 3. The returned `if` is lowered
(src/validate.js lowerReturnedIfs) after the destructure's count is checked, so the check sees one
value. The same `if` destructured directly (`x, y = if (m == 0) pair() else tri()`) says `returns
3`, rightly.

## Expect

- The refusal names a count the function returns on one of its paths.
- A `front` test.

## Closed (2026-12-29)

Right on `main` (65bd5e8d3). The refusal names the count of one of the function's paths, not 1.
