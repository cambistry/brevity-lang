---
created: 2026-12-29
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-name-is-taken-for-another-of-its-spelling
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

## Done

On the parent's branch, `t/every-name-and-call-has-its-type`, as its own commit.

1. src/type_patterns.js `lowerActorKeys`: a Reply's bare field of an opened key (`return n`, `return :n`)
   is read as `b.n`, as any use is.
2. src/bare_calls.js: `resolve` decides by the name's binding (src/names.js): a local bound to a function
   literal, or an actor's `FunctionDecl`, is its call; a param, a value or a cell is a read. Spelling
   decides only for a node no binding reached. `lowerBareCalls` runs after `resolveNames`; the
   `x as Function` refusal stays where it ran, ahead of the passes that lower `as` (`refuseFunctionAs`).
3. src/parser.js `forwarding`: a named param keeps its key when renamed `__fwd<i>`.
4. Rust (src/codegen/rust/program.js): the dispatch's `_s` is split by the tags a call within the program
   carries (`Value::Arg`), so a clause's guard sees a named arg as named. On `main`, any overload called
   with a named arg (`f = (a Integer, k: Text) -> a`, `f << (x Integer) -> x`, `f(1, k: "a")`) replied
   `null` on rust.

Tests: `__tests__/front/functions/name_by_binding.front.test.js` (each case's tree: the opened key's read,
the shadowing param read and bound as the lambda's, a local of no params and `bump!` still called, the
forward's key); `__tests__/functions/name_by_binding.test.js` (each case replied, on every target).

### Probed

Each shape run (`@go`), js / erlang / rust. ✓ the reply expected; ✗ a compile error, or `null` on rust.

| Shape | `main` | branch |
|---|---|---|
| file function, opened key replied bare | ✗ ✗ ✗ `'n' is not defined` | ✓ ✓ ✓ |
| file function, opened key replied `n: n` | ✓ ✓ ✓ | ✓ ✓ ✓ |
| handler, opened key replied bare | ✗ ✗ ✗ | ✓ ✓ ✓ |
| a class's function, opened key replied bare | ✗ ✗ ✗ | ✓ ✓ ✓ |
| lambda, opened key replied bare | ✗ ✗ ✗ | ✓ ✓ ✓ |
| class's function, lambda param shadowing a local function | ✗ ✗ ✗ `'q' takes arguments` | ✓ ✓ ✓ |
| lambda param shadowing a file function | ✓ ✓ ✓ | ✓ ✓ ✓ |
| function param named as a file function (`get`) | ✓ ✓ ✓ | ✓ ✓ ✓ |
| local of no params, bare, is its call | ✓ ✓ ✓ | ✓ ✓ ✓ |
| file overload tuple, named arg | ✗ ✗ ✗ `named: __fwd1` | ✓ ✓ ✓ |
| file overload tuple, positional | ✗ ✗ ✗ (the clause's forward fails to compile) | ✓ ✓ ✓ |
| local overload tuple, named arg | ✗ ✗ ✗ | ✓ ✓ ✓ |
| `f << …` overload, named arg | ✓ ✓ ✗ (`null`) | ✓ ✓ ✓ |
| overload tuple rebound (`r = h`), called | ✗ ✗ ✗ `'r' is a tuple, which isn't called` | ✗ ✗ ✗ the same |

The last is `a-tuple-of-functions-is-called-wherever-it-stands` (To Do), not this ticket's. Not probed: a
remote's opened key; the `q` param's type (`Anything` vs `Integer`), open as above.

## Merged from

- `an-actor-s-key-opened-and-replied-bare-is-defined`
- `a-bare-name-is-read-as-a-function-by-its-spelling-not-its-binding`
- `an-overload-forwards-a-named-arg-by-its-key`

Each holds its own history, probes and send-backs. What is listed above was rechecked on `main`
(22b94877c, 2026-12-29).
