---
created: 2026-12-18
---
# A ternary `c ? a : b` should build the same node as `if (c) a else b`

Design: `notes/ternary-operator-2026-12-18.md`.

Today: a value is chosen by `if (c) a else b` (`notes/single-expression-if-2026-12-06.md`). A
spaced `?` after `)` is a presence test (`(x) ?`), a glued `?` ends a name (`ready?`), and no `?`
starts a conditional.

Expect:

- `c ? a : b` parses to the `if` node with both branches, so the condition rule, narrowing, typing
  and codegen come unchanged. Lowest precedence, below `??`, `or`, `and`; right-associative.
- A `?` with no `:` is a parse error where it's met.
- An expression continues after a trailing `?` and after a trailing `:`, as after a trailing
  binary operator.
- A branch that is a named tuple takes parens: `c ? (ok: 1) : (ok: 2)`.
- `if (c) a else b` keeps working.

Decide: first (the note's Open), whether `(e)?` takes only a glued `?`, freeing a spaced `?` after
`)` for the ternary, so `(count == 0) ? "none" : "some"` parses.

Done when: tests in `__tests__/syntax/` cover the forms above on every target, and the style line
in `memory/compiler.md` prefers `?:` for choosing a value.
