# The element's index in `over` and the List functions — 2026-12-04

Decided with the user (ticket `over-gives-its-function-the-element-s-index`). Builds on
`nullable-reads-2026-12-03.md`.

## Decision

- **A second positional param.** `over(xs) (x Text, i Integer) -> {…}` gives each element and
  its index, an Integer from 0. A function of one param gets the element alone.
- **The List functions too.** `List.map`, `filter` and `find` are `over`, so theirs take it.
  `reduce`'s is its third, `(acc, x, i)`; without a seed the first element is the
  accumulator, so the indices start at 1.
- **By reference too.** `over(xs, &f)` of a function of two params, the actor's or a local
  lambda, gets the index as one written in place does.
- **More params than the slot gives** (three for `over`, four for `reduce`) is a compile error.
- **No special case for reads.** `List.at(ys, i)` with `i` from `over(xs)` stays `T?`, even when
  `ys` is `xs`: the element is already in hand there.

## Why

Walking two lists in step, or using a position, took a `repeat while` with a counter and an
`as T` on each read. The index as a param replaces the counter; the in-step read keeps its
`as T`, as any read by position does.
