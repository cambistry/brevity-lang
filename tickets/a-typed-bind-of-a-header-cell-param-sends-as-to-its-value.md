---
created: 2026-12-18
---
# A typed bind of a header's cell param sends `$as` to its value

Found working `a-spread-destructure-of-a-cell-binds-no-names`; the same on `main` (2bfac507).

```brevity
*(
  coords: *Point
) -->

term Point(Integer, Integer)

@shift. = (dx Integer, dy Integer) -> {
  p Point = coords
  x, y = ...p
  coords <- Point(x + dx, y + dy)
}
```

`shift.(3, 4)` with `coords` made `Point(1, 2)`: no target reads the cell. js sends
`{ op: { $as: 'Point' }, ty: 'Type', to: { __type: 'Point', 0: 1, 1: 2 } }` (the value as the
address); erlang and rust send it `to: 'coords'`. A header param is taken for a dependency (it
is one, `FileParam`) and a typed bind of a dependency asks it for the type, as an actor's is.

Want: `p Point = coords` reads the cell's value, as a file cell's typed bind does; `(4, 6)` after
the shift, with a runtime test on every target.
