---
created: 2026-12-29
blocked: paused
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

## Blocked

Paused (2026-12-29): the parent `every-name-and-call-has-its-type` handed to another station by the user.
The work is on the parent's branch, `t/every-name-and-call-has-its-type`, as the commit
`WIP: a-name-is-taken-for-another-of-its-spelling`, above its two children's commits.

Done there, each case of the Problem compiling:
1. src/type_patterns.js `lowerActorKeys`' `rewrite`: a Reply's bare field (`return n`, `return :n`) of an
   opened key is read as `b.n`, as any use is (the field's `expr`, or `key`/`value` for a sigil).
2. src/bare_calls.js: `resolve` decides by the name's binding (src/names.js) where it has one: a local bound
   to a function literal, or an actor's `FunctionDecl`, is its call; anything else (a param, a value, a
   cell) a read. The spelling lookup stays for a node no binding reached. `lowerBareCalls` moved after
   `resolveNames` (src/validate.js); a call it makes points its callee to the binding; it skips a
   `FnRef`'s `read` (the function itself, which `resolveNames` adds).
3. src/parser.js `forwarding`: a named param keeps its key (`key: p.key || p.name`) when renamed `__fwd<i>`.

`npm run test:js` green on that tree (5,049); `test:front` was running when paused, its result unread.

Next: `test:front`; `front` tests of each (`__tests__/front/…`: the opened key replied bare, positional and
`:n`; the shadowing param `q` in both shapes, read not called, and `bump!` still lowered; the forward's key);
runtime tests of 1 and 3 on every target; the probe (work.md Self-review) and the gate (compile every
source the tests hold on `main` and the branch, per target, and name each difference); the Done section
with its `### Probed` table; then ready the parent's branch with the full suite and move this ticket to
Review. The `q` param's type (`Anything` vs `Integer`, above) stays open, as the ticket says.

## Merged from

- `an-actor-s-key-opened-and-replied-bare-is-defined`
- `a-bare-name-is-read-as-a-function-by-its-spelling-not-its-binding`
- `an-overload-forwards-a-named-arg-by-its-key`

Each holds its own history, probes and send-backs. What is listed above was rechecked on `main`
(22b94877c, 2026-12-29).
