---
created: 2026-12-19
---
# Rust: a header param's spread in a lambda in a class's function doesn't build

Follow-up of `a-spread-destructure-of-a-cell-binds-no-names` (accepted 2026-12-19, at b7462ece).
That branch binds a header param's spread in a handler, a lambda, the whole reply and a class's
function, every target. In a lambda inside a class's function rust doesn't build:

```brevity
*(
  coords: *Geo::Point
) -->
use Geo = "./geo"
C = *() -->
  @lam = {
    f = () -> {
      x, y = ...coords
      return x + y
    }
    return f()
  }
end C
c = C()
@inClassLam = { return c.lam() }
```

`./geo` provides `:Point` as `(Integer, Integer)`; `coords` made `Geo::Point(1, 2)`. js and
erlang reply `3`; rust `error[E0425]: cannot find value 'coords' in this scope`. A file cell
(`coords = *Point(1, 2)`) in the same lambda replies `3` on rust.

## Want

- `inClassLam` replies `3` on every target, with a runtime test.

## Blocked

Waits on `a-spread-destructure-of-a-cell-binds-no-names` landing: it is Accepted, not yet on
`main`, and this builds on its binding of a header param's spread. Nothing done yet; once it
lands, branch from `main` and start from the source above.
