---
created: 2026-12-18
---
# A header param typed by a type its own body declares compiles

Found reviewing `a-spread-destructure-of-a-cell-binds-no-names` (2026-12-18). On `main` (2bfac507):

```brevity
*(
  coords: *Point
) -->
term Point(Integer, Integer)
@shift. = (dx Integer, dy Integer) -> {
  coords <- Point(dx, dy)
}
```

compiles and runs on every target. A header is its body's constructor: a type declared in that body
can't type its params (notes/a-header-s-types-come-from-outside-its-body-2026-12-18.md). The type
comes from outside, `use Point = "./point"`.

## Want

- A compile error where a header's param (a file's `*(…)`, a class's) is typed by a type its own
  body declares, naming the type.
- `__tests__/classes/param_capabilities.test.js` ("file-level *Point write-cap") is written with
  `Point` from a `use`.
- Any other test or doc using the form is rewritten the same way.

## Decision (the user, 2026-12-19)

- **A class's header takes the same rule as a file's:** `Box = *(p: P) --> … end Box` is refused when
  `P` is declared inside `Box`; a type declared at file level, outside the class, may type it. The
  note's Open item is settled so.
- The rewrite of `__tests__/classes/param_capabilities.test.js` landed with
  `a-spread-destructure-of-a-cell-binds-no-names` (`use Geo = "./geo"`, `Geo::Point`).

Next: a check in src/validate.js that a header's param (a file's `initParams` past its
dependencies, a class's) has no type in it that the body it heads declares, naming the type;
tests for both.
