---
created: 2026-12-03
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
