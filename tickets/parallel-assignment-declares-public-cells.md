---
created: 2026-12-04
commit: https://github.com/cambistry/brevity-lang/compare/main...t/parallel-assignment-declares-public-cells
---
# Parallel assignment should declare public cells

Came up writing a board column's window (2026-12-04):

```brevity
@offset *Integer, @height *Integer = 0, 0
```

Two public cells, declared and given their values on one line. Parallel assignment exists for
plain names (`a, b = 1 as Integer, 2 as Integer`, `__tests__/operators/parallel_assignment.test.js`)
and a reply is taken apart the same way (`x, y = fn(3, 4)`).

Want: each name on the left may be a cell declaration, with its sigil and its `*Type`, public
(`@`), protected or private, at the actor's level and in a function's body, on js, erlang and
rust.

To settle first:
- What the form does today, on each target: a parse error, or something else.
- Whether the left side may mix cells with plain names (`@offset *Integer, n = 0, 5`).
- Whether a call's reply fills it (`@offset *Integer, @height *Integer = window()`), as it
  fills plain names.

## Decision (2026-12-07, the user)

- **Today:** every form is a parse error, the same on every target (the parser stops first): at
  the actor's level and in a body, public and private cells, mixed, from a call.
- **Mixing:** yes. Each item is what it would be on a line of its own: `@offset *Integer` a public
  cell, `n` a plain name (a local in a body; at the actor's level, what `n = 5` is there).
- **From a call:** yes, as for plain names. The reply is taken apart one value per item,
  positional in order; at the actor's level the call runs when the actor starts, as any cell's
  initial value does.

## Rejected (the user, 2026-12-07)

The branch (`t/parallel-assignment-declares-public-cells`, 09d8438a) rewrites the line into one
line per item before parsing, so it isn't parallel: an item's value sees an earlier item on the
same line (`c *Integer, k = 5, c` gives `k` 5), unlike the plain-name destructure.

Wanted: the right side is a tuple, destructured into the receivers. Every value is evaluated
first (`0, 7` is the tuple `(0, 7)`, a call's reply is one), then each item, a cell declaration
with its sigil and `*Type` or a plain name, takes its part, as the destructure does for plain
names. Build it in the parser's destructure, not as a token rewrite, so that errors point at the
item they concern and never name hidden names, and a wrong count says how many values the items
take. Moved to Inbox.

## Blocked (2026-12-07)

Waits on the user: local `main` holds `a527fd8d` (Board sync with a hub peer), not pushed, and
origin/main has two landings since (3f060c4f, 00b397a0), so `review.mjs` stops ("main and
origin/main have diverged"). The main checkout also has an uncommitted edit to
notes/tuple-is-a-form-2026-12-07.md. The question: push `main`, or may I rebase it onto
origin/main? Leaning: the user pushes it (it's their commit; the notes don't overlap).

Done, on `t/parallel-assignment-declares-public-cells` (c20e8ef9, on 00b397a0): the rejected
rewrite is gone; cell items are items of the parser's destructure, values read first, messages
show the items as written. Its test is green on js, erlang and rust; the js project is green.
Next: `node kanban/review.mjs parallel-assignment-declares-public-cells --test "npm run test"`.
