---
created: 2026-12-20
---
# A cell of a writing function type takes no lambda

Follow-up of `a-lambda-passed-to-another-actor-is-refused-by-a-reading-param` (accepted
2026-12-20). On `main` (81e3ba5e3) and that branch alike.

```brevity
c *Integer = 0
cw *() => (Integer) = () -> {
  c <- 1
  return 2
}
```

Refused: "function signature mismatch: expected () => (Integer), got () -> (Integer)". Written
`() => { … }`: "'=>' is only for signatures — a function body's arrow is '->'". So no lambda
fits a cell typed to a writing function.

Decided 2026-12-19 (that ticket): a lambda's writes claim is read from its body's effects,
whatever arrow it's written with. The match against the cell's type still reads the arrow.

## Want

- A lambda whose body writes fits a `=>` slot (a cell, a param, a typed bind) and one that
  doesn't write fits `->`; a writing one given to a `->` slot is refused. Tests on every target,
  the cell's lambda called through it.
