---
created: 2026-12-03
commit: https://github.com/cambistry/brevity-lang/commit/23b986f4ba8e74a54a2eb80719a67d3b27f0b128
---
# Design: A range of Integers to iterate

There is no counted loop: no range, no `for`. Counting is a `repeat while` with a counter kept by
hand (`i *Integer = 0` … `i <- i + 1`). `over-and-reduce-accept-an-integer-as-the-list` made
`over(n)` an error and left a range form as a design question; this is it.

Options:
1. A List function: `List.range(n)` (0 to n-1), maybe `List.range(a, b)`, fed to `over`/`reduce`.
   No new syntax.
2. A range literal: `0..n` (exclusive or inclusive to decide), a List wherever one is taken.
3. A loop form: `repeat for i in 0..n {…}` beside `repeat while`/`until`.

Leaning: 1 first (no syntax, works with everything that takes a list); 2 if it reads better.
Brevity has no `break`; an early exit is `catch` (`notes/catch-2026-03-30.md`).

Pairs with `over-gives-its-function-the-element-s-index`.

## Decisions (2026-12-04)

What exists: no range; the lexer refuses `..` after a name and reads `...` as the ellipsis. With
`over`'s index, a counted loop is `over(List.range(n)) (i) -> …`.

1. **The form:** a List function, `List.range(n)` and `List.range(a, b)`, fed to
   `over`/`reduce`/`List.map`. A literal `a..b` is designed apart
   (`design-a-range-literal`), possibly as its own data type.
2. **Bounds:** half-open, as indices are: `range(n)` is 0 to n-1, `range(a, b)` is a to b-1.
3. **A step:** a third arg, `range(a, b, step)`, its sign the direction (`range(5, 0, -1)` is 5
   to 1); a step of 0 is an error.
4. **An empty range:** `range(5, 2)` (with a positive step) is `[]`, not an error.

Next: `List.range` on js, erlang and rust (a List method, `src/list_methods.js`), its tests, and
the bv board's plain counted loops.
