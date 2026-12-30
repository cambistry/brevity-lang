# A name declared without a value (2026-12-17)

`x Integer`, then `x = 42`, is the one-line form `x Integer = 42` at the assignment.

## Decision

- **Its value is checked against the declared type,** as the one-line form's is: `p Point`, then
  `p = (x: 1, y: 2)`, is refused as `p Point = (x: 1, y: 2)` is.
- **Assigned before any read, on every path.** A read before the assignment (a closure defined
  before it included), or an assignment on only some paths, is a compile error.
- **A later assignment is a rebind,** as after the one-line form: held to the declared type
  (`x Integer`, `x = 1`, `x = 2` is 2; `x = "a"` is refused: a rebind keeps its name's type).
- **On every path** means in the block the name is declared in, or as the last statement of
  each branch of an `if` there (an `else if` chain included, with a final `else`). The `if` is
  then the bind's value: `z Text; if (c) { z = "a" } else { z = "b" }` is
  `z Text = if (c) "a" else "b"`. An assignment in a loop, in one branch, or before a
  branch's last statement is refused.
- **A file is an actor scope, with a body's rule** (2026-12-18): the split form, its first bind
  and a rebind are the same there. `x Integer`, then `x = 42`, is `x Integer = 42`; `xs = [1]`,
  then `xs = [2, 3]`, rebinds it. The lines run in order as the actor is made, its handlers after,
  so a handler reading a rebound name sees the value it holds once the actor is made, wherever the
  handler is written.
- **A subclass inherits a cell's lines whole** (2026-12-29): a cell's initial lines are the
  nearest class's that assigns it, all of them, in order. A parent's `a = 1`, `a = a + 1` is `2`
  in a subclass that doesn't assign `a`.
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
