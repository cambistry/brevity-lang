---
created: 2026-12-13
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-spread-destructure-of-a-cell-binds-no-names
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

## Done

- Traced: the destructure was there after parsing and gone before name resolution. A header's
  params are the file's dependencies (`FileParam`), so `x, y = ...coords` was taken for a
  destructure of a service's members (`isDIBodyDestructure`, src/validate.js): folded into the
  dependency, the statement removed, its names never bound. A file cell is no dependency, so its
  destructure stood.
- A destructure of a service's members is one of a dependency that isn't a header's param, and
  not of a spread (`...v` reads a value's fields).
- Test: `__tests__/classes/param_capabilities.test.js`, the file-level `*Point` param reads its
  parts again (`x, y = ...coords`, then `coords <- Point(x + dx, y + dy)`), every target.

### Probed

| Shape | `main` | branch |
|---|---|---|
| header `coords: *Point`, `x, y = ...coords` | "'x' is not defined" | `(1, 2)` shifted by `(3, 4)` is `(4, 6)`, js, erlang, rust, browser |
| the same, `(x, y) = ...coords` | the same error | compiles |
| a service's members destructured (`:a, :b = Dep`) | binds them | the same (the full js project) |

Filed: `a-typed-bind-of-a-header-cell-param-sends-as-to-its-value` (Exterminate): the two-line
form `p Point = coords` sends `$as: Point` on every target (js to the value, erlang and rust to
`coords`), `main` too; another path (a typed bind of a dependency).

## Sent back from review (2026-12-18)

The branch's test is written in a form that should never compile: a header param typed by a type
its own body declares (`*(coords: *Point) -->` with `term Point(…)` below it). The type comes from
outside, `use Point = "./point"` (notes/a-header-s-types-come-from-outside-its-body-2026-12-18.md;
the compile error is `a-header-param-typed-by-a-type-its-own-body-declares-compiles`, Exterminate).

On erlang, the destructure in a class's function doesn't build:

```brevity
C = *() -->
  @get = {
    x, y = ...coords
    return x * y
  }
end C
@inClass = {
  return C().get()
}
```

| Shape | `main` | branch |
|---|---|---|
| handler, lambda, whole reply: `x, y = ...coords` | `'x' is not defined` | js, erlang right |
| a class's function (above) | `'x' is not defined` | js, rust `2`; erlang `variable 'Coords' is unbound` (`child_c_handle_op(<<"get">>…)`) |

A file cell (`coords = *Point(1, 2)`) spread in a class's function is right on erlang.

Before readying again:

1. The test's `Point` comes from a `use` (a remote providing it), and `x, y = ...coords` binds its
   names in that form, every target.
2. Erlang: the destructure in a class's function builds and replies `2`, with a test; or filed
   (top of To Do) and named.

### Answered (2026-12-18)

Rebased onto `main` e3078268.

1. **The test's `Point` comes from outside the header's body:** a service's, `use Geo = "./geo"`
   after the header, `coords: *Geo::Point` (`classes/param_capabilities.test.js`, as in
   `a-typed-bind-of-a-header-cell-param-sends-as-to-its-value`). `use Point = "./point"` naming the
   type itself isn't a form today: `use X = "./x"` binds a service.
2. **Erlang, a class's function:** a spread of a term read the header param as a local variable
   (`Coords`, unbound): the class's own cells don't hold the file's, so it wasn't taken for a cell,
   and the source being an outer read wasn't asked. An outer read is read from the actor around
   (src/codegen/erlang/statements.js, the term's spread). `2`.
3. Tests: the cell's spread in a handler (`3`), a lambda (`12`), the whole reply (`[1, 2]`), a class's
   function (`2`), and the write (`[4, 6]`); every target.

| Shape | `main` js / erlang / rust | branch, all three |
|---|---|---|
| handler `x, y = ...coords` | `'x' is not defined`, all | `3` |
| lambda | the same | `12` |
| the whole reply | the same | `[1, 2]` |
| a class's function | the same | `2` (erlang `Coords` unbound before this) |
| `coords <- Geo::Point(x + dx, y + dy)` | the same | `[4, 6]` |
