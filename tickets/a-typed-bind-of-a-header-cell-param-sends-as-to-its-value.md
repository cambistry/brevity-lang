---
created: 2026-12-18
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-typed-bind-of-a-header-cell-param-sends-as-to-its-value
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

## Done

On `t/a-typed-bind-of-a-header-cell-param-sends-as-to-its-value`.

- Cause: each target's typed bind of a dependency (`n T = Svc`) asks it `$as T`, and a header's
  params are dependencies (`FileParam`). `src/as_check.js` already reads a header param as a value
  (its actor sources leave `FileParam`s out), so the bind reached codegen as a plain read, and
  codegen sent the `$as`.
- Each target keeps `serviceNames`, the dependencies that aren't header params, and asks only
  those (js `genTypedAssignStmt`, erlang's typed assign, rust `handleTypedAssign_DepServiceRef`).
  A typed bind of a header param reads it as one of a file cell does: checked by `as_check` where
  the type isn't settled at compile time, otherwise the value as it is.
- Test on every target, `classes/param_value_bind.test.js`: `p Point = coords` then `x, y = ...p`
  in a handler (the shift, `(1, 2)` to `(4, 6)`), a private function and a lambda.

### Probed

| Shape | `main` | branch |
|---|---|---|
| `p Point = coords` in a handler, `*Point` header param | js `$as` to the value, erlang and rust `$as` to `coords`: the cell unread | `(4, 6)` after `shift.(3, 4)`, js, erlang, rust, browser |
| the same in a private function, a lambda | as above | reads it, every target |
| `c Box = b`, a header param `b: @Box` (compiled; js, erlang, rust) | compiles; js asks `b` `$as Box` | compiles; reads `b` as it is, as a file cell holding a `Box` is read |

Not run: the `@Box` header param (constructing a header param that holds an actor needs a test
harness for it; the shape compiles on every target, and the read follows `as_check`'s rule for a
file cell holding one).
