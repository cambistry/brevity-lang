---
created: 2026-12-08
---
# Fix: an own function as a class's construction arg fails on erlang and rust

Follow-up of `a-function-field-built-here-holds-the-function-not-its-address`, which made `&own`
in a type's construction the function's address.

Problem:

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

Js replies 5 for both, rightly: the instance is handed the function itself. Erlang replies
`ex: { positional: 'error' }` (and `named`), and rust doesn't build (E0716, a temporary dropped
while borrowed).

Lowering the arg to the address as a type's construction does (`FnAddress`, src/validate.js
`lowerFnRefReplies`) isn't enough: on js the instance's `g()` then replies an error. `#<:~own>` is
relative to the actor that built the instance, and the instance calls it from its own place.

Problem, the same root, inside a class's body: a type built there with the file's function as a
field (from the review of `a-function-field-built-here-holds-the-function-not-its-address`,
2026-12-08; probed 2026-12-09 on that branch):

```brevity
term R(Integer, f: () -> (Integer))
own = { 5 }
Inner = *{ @g = {
  r = R(0, f: &own)
  r.f()
} }
i = Inner()
@go = { i.g() }
```

js replies `ex: { go: 'error' }`; erlang and rust post `{ op: '~own', to: '~own', from:
':~Inner:1:g' }` outward. `#<:~own>` resolves against the instance, not the file that holds `own`.
Tests: this case too, every target.

Expect: `g()` in the class reaches the builder's function on every target.

Decide: what the instance's param holds (the address, resolved against the builder), so it does.

Tests: the two cases above on every target.

## Closed (2026-12-29)

Merged into `a-class-can-t-use-the-file-s-function-as-a-value`.
