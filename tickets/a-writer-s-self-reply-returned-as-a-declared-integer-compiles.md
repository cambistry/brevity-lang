---
created: 2026-12-20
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
