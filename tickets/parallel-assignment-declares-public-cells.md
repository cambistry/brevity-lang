---
created: 2026-12-04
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
