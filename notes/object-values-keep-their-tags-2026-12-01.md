# An Object's values keep their tags — 2026-12-01

Decided with the user (ticket `a-reply-of-a-typed-value-goes-out-without-ty`). Builds on
`untyped-messages-are-suspect-2026-11-27.md`: every value a message carries is tagged.

## Decision

- **A spread of an `Object` (`return ...s`) is tagged by its values.** An Object keeps each
  field's tag from where it was made; the `Object` annotation hides the fields' types from the
  compiler, not from the wire. A spread of a handler's own args (`...args`) is tagged as they
  came.
- **A tail value (`{ a + b }`, a clause's `-> 1`, a `catch` at the tail) is tagged** as its type,
  or by the value where its type isn't known.
- **An `if` used as a value has the type its branches share;** a branch that fails (a clause
  list's no match, `fail`) gives no value, so no type.
- **A list destructure's items** take the list's types: `[h, ...t] = xs` with `xs List[Integer]`
  binds `h Integer` and `t List[Integer]`.
