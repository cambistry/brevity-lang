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

## Blocked

Waits on the user's decisions (2026-12-04). What exists: no range; the lexer refuses `..` after a
name and reads `...` as the ellipsis, so a literal `0..n` means lexer work and meets `0.5`. With
`over`'s index (`over-gives-its-function-the-element-s-index`), a counted loop over a range is
`over(List.range(n)) (i) -> …`.

1. **The form.** (a) A List function, `List.range(n)` and `List.range(a, b)`, fed to
   `over`/`reduce`/`List.map`; (b) a literal `a..b`; (c) a loop form `repeat for i in …`.
   Leaning: (a) alone, now: no syntax, works with everything that takes a List; a literal later
   if it reads better.
2. **The bounds.** Leaning: half-open, as indices are: `range(n)` is 0 to n-1, `range(a, b)` is a
   to b-1.
3. **A step.** Leaning: a third arg, `range(a, b, step)`, its sign the direction
   (`range(5, 0, -1)` is 5 to 1); a step of 0 is an error.
4. **An empty range.** Leaning: `range(5, 2)` (with a positive step) is `[]`, not an error, as
   an empty loop.

Done: nothing; no worktree. Next: with the answers here, `List.range` on js, erlang and rust
(a List method, `src/list_methods.js`), its tests, and the bv board's plain counted loops.

## Responses

1. Let's start with (a), and file a ticket to design (b), which is possibly its own data type.
2. Sounds good
3. Sure
4. Ok
