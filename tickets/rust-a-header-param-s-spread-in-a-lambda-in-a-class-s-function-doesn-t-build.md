---
created: 2026-12-19
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-header-param-s-spread-in-a-lambda-in-a-class-s-function-doesn-t-build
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

## Done

Rust's lambda value (`rustLambdaValue`, src/codegen/rust/expressions.js) gathered as captures the
names its body reads that the scope around it binds or types. In a class's function the file's
`coords` is typed there (the class's names read from the actors it's declared in), so the lambda
stored `json!(coords)` from a local that doesn't exist. A name marked `outer` (read from an
enclosing actor, `outer_read`) isn't captured: the lambda's body reads it there already.

Test: `__tests__/classes/param_capabilities.test.js`, "its parts by its spread: in a handler, a
lambda, the whole reply, a class's function and a lambda in it", every target: `3`.

### Probed

| Shape | `main` js / erlang / rust | branch, every target |
|---|---|---|
| the ticket's: `x, y = ...coords` in a lambda in `C`'s function | `3` / `3` / E0425 | `3` |
| the same in `C`'s function, a handler, a file lambda (existing) | pass | unchanged |
| the rest of the suite | | full js green |
