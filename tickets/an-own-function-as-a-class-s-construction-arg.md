---
created: 2026-12-08
---
# An own function as a class's construction arg

Follow-up of `a-function-field-built-here-holds-the-function-not-its-address`, which made `&own`
in a type's construction the function's address.

```brevity
Box = *(g () -> (Integer)) -> {
  @run = { g() }
}
Named = *(g: () -> (Integer)) -> {
  @run = { g() }
}
own = { 5 }
@positional = {
  b = Box(&own)
  b.run()
}
@named = {
  b = Named(g: &own)
  b.run()
}
```

Js replies 5 for both: the instance is handed the function itself. Erlang replies
`ex: { positional: 'error' }` (and `named`), and rust doesn't build (E0716, a temporary dropped
while borrowed).

Lowering the arg to the address as a type's construction does (`FnAddress`, src/validate.js
`lowerFnRefReplies`) isn't enough: on js the instance's `g()` then replies an error. `#<:~own>` is
relative to the actor that built the instance, and the instance calls it from its own place.

Decide: what the instance's param holds (the address, resolved against the builder), so `g()` in
the class reaches the builder's function on every target.

Tests: the two cases above on every target.
