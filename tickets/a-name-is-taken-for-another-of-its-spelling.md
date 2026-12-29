---
created: 2026-12-29
---
# Fix: a name is resolved by its spelling, or loses its binding

Problem: each of these is refused on every target, and should compile.

```brevity
Box = () -> *{ @n *Integer = 1 }
f = (b Box) -> {
  :n = b
  return n                                 \ "'n' is not defined"; `v Integer = n`, `return v` compiles
}

@param = {
  q = (x Integer) -> x
  return List.map([1], (q) -> q)           \ "'q' takes arguments": the lambda's param, taken for the local
}
@paramOfNone = {
  q = () -> 7
  return List.map([1], (q) -> q)           \ "'q' is an Integer, which isn't called": its read made a call
}

h1 = (a Integer, k: Text) -> a
h2 = (x Integer) -> x
h = (&h1, &h2)                             \ "Got 1 positional, named: __fwd1", called or not
```

## Expect

1. **A key opened from an actor replies as any local does.** `lowerActorKeys` (src/type_patterns.js)
   rewrites later uses of `n` to `b.n`, and misses a reply's bare name, held as a Reply field's name.
2. **Whether a bare name is a call is decided by its binding,** once names are resolved: bound to a
   function of no required params, it's its call; to a param, a local value or a cell, a read.
   `lowerBareCalls` (src/bare_calls.js) looks it up by spelling. `[1]` for both above; `bump!` still
   lowered to its call.
3. **An overload's forwarding lambda keeps a named param's key** (`key: p.key || p.name`; `forwarding`,
   src/parser.js), only its local name renamed, and forwards by it: `h(1, k: "a")` replies `1`.

Tests: a `front` test of each, and a runtime test of 1 and 3 on every target.

Open, wider than this ticket: the user (2026-12-24) expects the lambda's `q` typed `Anything`, inferred
from the untyped List `[1]`; the typer gives `Integer`. It's a rule about a List literal's element type.
Expect 2 holds either way.

## Merged from

- `an-actor-s-key-opened-and-replied-bare-is-defined`
- `a-bare-name-is-read-as-a-function-by-its-spelling-not-its-binding`
- `an-overload-forwards-a-named-arg-by-its-key`

Each holds its own history, probes and send-backs. What is listed above was rechecked on `main`
(22b94877c, 2026-12-29).
