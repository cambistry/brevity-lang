---
created: 2026-12-20
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-writer-s-self-reply-returned-as-a-declared-integer-compiles
---
# A writer's self reply, returned from a function declared `Integer`, compiles

Found working `a-local-function-written-as-an-expression-that-writes-needn-t-be-named-bang`
(2026-12-20), on `main` (c253f0f49), on js, erlang and rust.

```brevity
c *Integer = 0
bump! = (x Integer) -> { c <- x }
@h! = {
  g! = () : Integer -> { return bump!(1) }
  return g!()
}
```

Problem: compiles. `bump!` has no declared type, so it replies self (the actor), and `g!` declares
`Integer`. Not run: what `h!` replies on each target.

Expected: refused, as a reply of the wrong type is: `bump!(1)` is the actor, not an `Integer`.
Probe the same at file level and in a class's function; a compile-error test for each.

## Done

- src/validate.js: an actor (`Actor`, the type a writer's self reply has, src/typing.js) is never
  a scalar, so a type of scalars alone judges it (`actorAsScalar`); a class's or an interface's
  type still can't. A function declaring a scalar type that returns a writer's self is refused:
  "'f!' declares 'Integer', and a path returns Actor (line 4)", at file level, as a local
  function's (`This function …`), a handler's and a class's handler's.
- A bind of a writer that only returns self (no path returns a value) to a scalar type is refused
  as one with some self paths is: "Cannot bind 'v Integer' to 'bump!()' — it returns self, not a
  value". It returned early, its value paths none. Bound to `Actor`, or untyped, it binds.
- Tests: `__tests__/functions/return_types.test.js` (returned, three places) and
  `__tests__/functions/return_shapes.test.js` (bound, refused; bound to `Actor`, taken). Green on
  js, erlang, rust and browser; the js project green (389 suites).

### Probed

Compiled on js, erlang and rust, alike on each (`main` 165220cf9, the branch).

| shape | `main` | branch |
|---|---|---|
| `g! = () : Integer -> { return bump!(1) }`, a local (the ticket's) | compiles | refused |
| the same at file level, `f!` | compiles | refused |
| a handler `@h! = () : Integer -> { return bump!(1) }` | compiles | refused |
| a class's handler, `: Text`, `return w!()` | compiles | refused |
| `v Integer = bump!(1)` | compiles | refused, "it returns self, not a value" |
| `g! = () : Integer \| null -> …` | compiles | refused |
| `v Actor = bump!(1)` | ok | ok |
| `v = bump!(1)`; `bump!(1)` as a statement | ok | ok |
| `f! = () : self -> { return bump!(1) }`; untyped `f!` returning it | ok | ok |
| `mk = () : K -> { return k }`, an instance | ok | ok |

Not run: what the refused shapes replied on `main` (each now a compile error).

## Sent back from review (2026-12-20)

`return bump!(1)` declared `: Integer` is refused. Three paths that return a writer's self still
compile, though their Text versions are refused on main:

| shape | branch | the Text version, main |
|---|---|---|
| a braced tail, `f! = () : Integer -> { bump!(1) }` | compiles; js, erlang `ex: "as Integer: got Text"` | `{ c <- 1; "x" }` refused |
| an if-expression, `return if (x > 0) bump!(x) else 0` | compiles; `ex: error` | refused ("a path returns Text \| Integer") |
| a tuple element, `: (Integer, Integer)` with `return (bump!(1), 2)` | compiles; `ex: error` | `("a", 2)` refused |

`actorAsScalar` matches only a type that is exactly `'Actor'`, and the tail isn't checked.

1. Refuse all three: the tail value, a union holding `Actor`, a tuple's element; a compile-error
   test of each, where the existing ones are.
