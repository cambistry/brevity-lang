---
created: 2026-12-13
---
# A spread destructure of a header param's cell binds no names

A spread destructure whose source is a file's header param cell (`*(coords: *Point) -->`) binds
nothing: the next line's read of a name it binds is "not defined". A file cell
(`coords = *Point(0, 0)`) is fine, bare or parenthesized (`cx, cy = ...coords`). On `main`
(de96646f) too.

```brevity
*(
  coords: *Point
) -->

term Point(Integer, Integer)

@shift. = (dx Integer, dy Integer) -> {
  x, y = ...coords
  coords <- Point(x + dx, y + dy)     // 'x' is not defined (line 9)
}
```

Parenthesized (`(x, y) = ...coords`) fails the same way. Binding the cell's value first compiles:

```brevity
  p Point = coords
  x, y = ...p
```

The parse is a `DestructureAssign` with `spreadSource: true` and source `Identifier coords`;
name resolution (src/names.js) doesn't bind its pattern. A term's fields are read only from its
spread (notes/a-type-value-destructures-only-by-spread-2026-12-05.md), so this is the one way to
read a cell holding a term's parts.

Found in `typed-tree-bindings-and-one-typing-pass`: `__tests__/classes/param_capabilities.test.js`
read `coords.x` (a positional term has no field `x`). There the two-line form fails too, on js: the
typed read `p Point = coords` of the `*Point` file param sends `$as` to the value. So that test now
replaces the cell whole without reading it; it reads the parts again once this lands
(`x, y = ...coords`, then `coords <- Point(x + dx, y + dy)`).

Done when: the one-line form binds `x` and `y`, with a test on every target.
