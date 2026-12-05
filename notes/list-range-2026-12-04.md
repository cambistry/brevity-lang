# A range of Integers: `List.range` (2026-12-04)

Brevity has no counted loop: no `for`, no range literal. A counted loop is `over` a range.

## Decision

A List function, not syntax: it works with everything that takes a List (`over`, `reduce`,
`List.map`, `List.filter`).

- `List.range(n)`: 0 to n-1.
- `List.range(a, b)`: a to b-1. Half-open, as indices are.
- `List.range(a, b, step)`: by step, its sign the direction (`List.range(5, 0, -1)` is 5 to 1).
- A range that goes nowhere is empty, not an error: `List.range(5, 2)`, `List.range(0)`.
- A step of 0 is an error at run time.
- Its args are Integers. It makes a list rather than reading one, so it has no method form
  (`xs.range(…)`) and no bang form.

```brevity
squares List[Integer] = over(List.range(4)) (i) -> i * i
```

## Open

A literal, `a..b`, possibly its own data type (a range that isn't a List until iterated), is
designed apart (`design-a-range-literal`). The lexer refuses `..` after a name and reads `...`
as the ellipsis, and `0..5` meets `0.5`.
