---
created: 2026-12-04
commit: https://github.com/cambistry/brevity-lang/commit/fd19a2031d626969525e2d6f65988da86ce94548
---
# values in params for overloads

For overloading, for instance:

fn = (x, state: "done") -> ...
fn << (x, state: Text) -> ...

## Decision (2026-12-04)

- **A literal in a param's place is a value the clause matches, never a default.** Named,
  `(x, state: "done")`; positional, `("done")`, `(0)`. A call takes the clause only when the
  arg equals it (`==`); else the next clause is tried, as for a type that doesn't fit.

  ```brevity
  fn = (x, state: "done") -> …
  fn << (x, state: Text) -> …
  fact = (0) -> 1
  fact << (n Integer) -> n * fact(n - 1)
  ```

- **A default is written with `=`:** `(x Text = "done")` positional, `(status: Text = "done")`
  named, `(status: = "done")` named with its type from the default. `name: literal` is no
  default.
- **A named value param binds its key** as a local of that value (`state` is `"done"` in the
  body). A positional one binds nothing.
- **The values:** literals (Text, Integer, Float, Decimal, Boolean, null), and `|` of them, as
  clause-list heads (`state: "done" | "closed"`).
- **The service document shows a value param as its type** (`state: Text`): the wire has no
  literal types, and which value picks a clause is the callee's.
