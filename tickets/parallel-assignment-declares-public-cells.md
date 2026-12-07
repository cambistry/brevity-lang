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
