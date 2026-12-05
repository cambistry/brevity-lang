---
created: 2026-12-03
---
# `over` gives its function the element's index

`over(xs) (x) -> {…}` gives each element but not its index, so code that walks two lists in step
writes a `repeat while` with a counter and reads each list with `List.at(ys, i)`. Each of those
reads is a `T?` (`notes/nullable-reads-2026-12-03.md`), so each needs an `as T`, though it can't
miss. The bv board has 45 `repeat while` loops, mostly of this kind (`List.at(claimOwn, i)` beside
`List.at(claimTags, i)` in `kanban/bv/__main__.bv`).

Proposal: a second param, the index: `over(xs) (x Text, i Integer) -> {…}`.

To decide:
- The spelling: a second positional param, or a named one (`i: Integer`).
- Whether `List.map`, `filter`, `find` and `reduce` take it too.
- Whether a read `List.at(ys, i)` with `i` from `over(xs)` stays `T?` (it does unless `ys` is
  `xs`: probably no special case).

Pairs with `a-range-of-integers-to-iterate` (counting with no list).

## Blocked

Waits on the user's decisions (2026-12-04):

1. **Spelling.** A second positional param, `over(xs) (x Text, i Integer) -> {…}`, or a named
   one, `(x Text, i: Integer)`. Leaning: positional, optional: a function of one param gets the
   element as today; one of two gets the index too.
2. **Which functions.** `List.map`, `filter` and `find` are `over` underneath, so they'd take it
   with no more work; `reduce`'s function is `(acc, x)`, so its index would be a third param.
   Leaning: all of them, `reduce`'s third.
3. **`List.at(ys, i)` with `i` from `over(xs)`.** Leaning: stays `T?`, no special case, even when
   `ys` is `xs` (the element is already in hand there).

Done: nothing; no worktree. Next: with the answers in place of this section, write the forms on
js, erlang and rust, then use them in the bv board's counted loops.

RESPONSE TO QUESTIONS

1. positional `(x Type, i Integer)` Should still support an arity-1 receiver
2. Agree: those functions should be implemented with `over`, indexing for free. (But test.)
3. Sounds good
