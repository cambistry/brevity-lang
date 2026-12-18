# A name declared without a value (2026-12-17)

`x Integer`, then `x = 42`, is the one-line form `x Integer = 42` at the assignment.

## Decision

- **Its value is checked against the declared type,** as the one-line form's is: `p Point`, then
  `p = (x: 1, y: 2)`, is refused as `p Point = (x: 1, y: 2)` is.
- **Assigned once, before any read, on every path.** A read before the assignment (a closure
  defined before it included), a second assignment, or one on only some paths is a compile error.
- **On every path** means in the block the name is declared in, or as the last statement of
  each branch of an `if` there (an `else if` chain included, with a final `else`). The `if` is
  then the bind's value: `z Text; if (c) { z = "a" } else { z = "b" }` is
  `z Text = if (c) "a" else "b"`. An assignment in a loop, in one branch, or before a
  branch's last statement is refused.
- **At file level, the same:** `x Integer`, then `x = 42`, is `x Integer = 42`.
- **A declaration of a name already bound** (`x = 1`, then `x Integer`), declared again, or
  followed by a typed bind of it (`x Integer = 5`) is a type annotation, as before: the types are
  checked to agree ("Conflicting type declarations").
- **A typed name in a body is never a param.** A lineal body's `n Integer` read before it's
  assigned is refused like any other; params are in the header
  (notes/lineal-definitions-2026-11-25.md).

## Reasons

The split form is the one-line form written in two places; anything else gives the same program
two meanings. Lowering it to the one-line form at the assignment reuses that form's checks and
codegen on every target, so no target carries an unassigned local.

## Open

- A one-line typed bind can be rebound (`a Integer = 1`, then `a = 2`, checked against its type);
  a split one can't. The ticket asked for "assigned once"; whether the split form should rebind
  as the one-line one does is open.
