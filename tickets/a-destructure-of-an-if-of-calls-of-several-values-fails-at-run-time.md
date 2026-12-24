---
created: 2026-12-24
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-destructure-of-an-if-of-calls-of-several-values-fails-at-run-time
---
# A destructure of an `if` of calls of several values fails at run time

From `one-answer-to-what-a-call-replies`' review (2026-12-24); on `main` too.

```brevity
pair = () -> { return 1, 2 }
other = () -> { return 3, 4 }
@nested = (m Integer) -> {
  x, y = if (m == 0) pair() else other()
  return x + y
}
```

`{ nested: 1 }`: js `ex: "'_': the destructure got 2 values for 1"`, erlang `ex: error`, rust
`re: 7` (right). It compiles on every target.

That ticket made the typer the one answer to what a call replies, refused a bind of one value
to such an `if` (`v Integer = if (…) pair() else other()`), and lowered a returned one
(`lowerReturnedIfs`). A destructure of one, each branch replying the destructure's slots, is
neither: each branch's reply should be destructured as a call's is.

## Want

- `x, y = if (c) pair() else other()` replies `7` on every target; typed slots too.
- A branch replying another count than the destructure's slots is refused at compile, as a
  destructure of a call is.
- A `front` test of the lowered form; one runtime test per target.

## Done

- `lowerDestructuredIfs` (src/validate.js), first among validateProgram's lowerings: a destructure
  whose source is an `if` every path of which gives a value destructures a call of a function whose
  value is that `if`, each branch returning its value. In a function's body (a handler's, a
  lambda's, a class's function's) the function is a local lambda, `__ifofN = () -> …`; in an
  actor's body (a file's, a class's) it's the actor's own function, called from the held cell
  (src/parser.js lowerBodyDestructures) and the destructure. Each branch's call runs once, its
  slots typed as a call's are, its count and names checked as a call's are. No codegen changed.
- An `if` with a path that gives no value (no `else`) isn't lowered: refused as on `main`.
- A hold, `...t = if …`, isn't lowered: it takes nothing apart. Lowered, rust's inlined lambda
  replies an `if` of tuples as one value (`core_types/tuple_held_reads` broke); filed with the
  hold's own gap (`...t = if (c) pair() else …` fails on js and erlang, as on `main`).
- The refusals name it as `the 'if'` (`called`/`written` in src/validate.js), never the minted
  function: `Arity mismatch: the 'if' returns 2 positional values, and this destructure takes 3`.
- Tests: `__tests__/front/destructure/if_sources.test.js` (the lowered form, in a function and a
  file's body; the count and name refusals), `__tests__/destructure/if_sources.test.js` (each
  target: both branches, typed and untyped slots, braced and else-if branches, named slots, a
  file's body and a class's).
- Filed: `a-hold-of-an-if-of-calls-of-several-values-fails-at-run-time`,
  `a-lambda-whose-value-is-a-tuple-replies-one-value`,
  `a-function-returning-an-if-of-differing-counts-is-said-to-return-one-value` (both on `main`).

### Probed

Each shape `x, y = if (…) … else …` run (js, erlang, rust), `main` | branch. ✓ the right reply.

| Shape | js | erlang | rust |
|---|---|---|---|
| handler, untyped slots | ✕ \| ✓ | ✕ \| ✓ | ✓ \| ✓ |
| file's body (cells) | ✕ \| ✓ | ✕ \| ✓ | ✓ \| ✓ |
| file's body, named slots | ✕ \| ✓ | ✕ \| ✓ | ✓ \| ✓ |
| class's body (cells) | ✕ \| ✓ | ✕ \| ✓ | ✕ \| ✓ |
| class's function | ✕ \| ✓ | ✕ \| ✓ | ✕ \| ✓ |
| in a lambda's body | ✕ \| ✓ | ✕ \| ✓ | ✓ \| ✓ |
| in a guard (`if … { …; return x + y }`) | ✕ \| ✓ | ✕ \| ✓ | ✓ \| ✓ |
| branches calling with args | ✕ \| ✓ | ✕ \| ✓ | ✓ \| ✓ |
| a branch calling on an instance (`b.two()`) | ✕ \| ✓ | ✕ \| ✓ | ✕ \| ✓ |
| named slots `:a, :b` | ✕ \| ✓ | ✕ \| ✓ | ✓ \| ✓ |
| typed named slots | ✕ \| ✓ | ✕ \| ✓ | ✓ \| ✓ |
| typed slots, else-if chain | ✕ \| ✓ | ✕ \| ✓ | ✓ \| ✓ |
| a branch a tuple `(5, 6)` | ✓ \| ✓ | ✓ \| ✓ | ✓ \| ✓ |
| `f = () -> (5, 6)`, `x, y = f()` (no `if`) | ✕ \| ✕ | ✓ \| ✓ | ✕ \| ✕ (filed) |
| hold `...t = if (c) pair() else pair()` (not lowered) | ✕ \| ✕ | ✕ \| ✕ | ✓ \| ✓ (filed) |
| hold `...t = if (c) (1, k: "a") else (2, k: "b")` | ✓ \| ✓ | ✓ \| ✓ | ✓ \| ✓ |

Compile, front end (no target decides it): more names than the `if` replies, a branch of one
value, a name no path replies (each in a function and a file's body), branches of 2 and 3 values:
refused on the branch, naming the `if`; on `main` each said `'y' needs a type`. No `else`: refused
on both. Not probed: a destructure of an `if` in a guard's condition or as an arg (not a
destructure); the deferred path (a branch calling a service), as `main` has no destructure of an
`if` of service calls either; a branch's side effect run once (a function that writes replies
nothing), shown by the lowered form instead: one call, destructured.

## Sent back from review (2026-12-24)

The ticket's case is right on every target, and so is a file's body (`a, b = if (true) pair() else
other()`, `re: 3`; the minted `__ifof0` is `unhandled` from outside). Moving a branch's body into a
function changes what its writes and its `return` belong to:

```brevity
k *Integer = 0
pair = () -> { return 1, 2 }
other = () -> { return 3, 4 }
step! = () -> {
  k <- k + 1
  return 1, 2
}
@go! = (c Boolean) -> {
  x, y = if (c) step!() else pair()
  return x + y + k
}
@w! = (c Boolean) -> {
  x, y = if (c) {
    k <- 5
    pair()
  } else other()
  return x + y + k
}
@early2 = (c Boolean, d Boolean) -> {
  x, y = if (c) {
    if (d) { return 5, 6 }
    pair()
  } else other()
  return x + y + 100
}
```

| Shape | `main` | branch |
|---|---|---|
| `@go!` (a branch calling a writer) | compiles; js, erlang fail at run time, rust `re: 5` | refused, all: `'__ifof0' writes (step!(…)), so it must be named '__ifof0!' or '__ifof0.'` |
| `@w!` (a branch setting a cell) | compiles | refused, all: `'__ifof0' writes (k <- …)` |
| `@early2`'s `return 0` (one value) | refused: `A branch of an 'if' used as a value can't return` | refused as `Arity mismatch: the 'if' returns 1 positional value` |
| `@early2` as written (`return 5, 6`) | refused, the same rule | compiles on js and erlang, `early2(true, true)` replies `111` (the `return` the lambda's); rust: `rust: a branch of a returned if, in a function inlined into a destructure, ends in no return` |

The second is a form accepted silently (memory/compiler.md). Either check before lowering (the
"can't return" rule; a minted function named a writer where a branch writes), or lower without a
function: each branch destructures its own call in place, `if (c) { x, y = pair() } else { x, y =
other() }`, the branches staying in the handler.

Before readying again:
1. A branch that writes (a writer's call, a cell's set) compiles and replies right on every target,
   in a writer handler; no error names `__ifof`.
2. A `return` in a branch of a destructured `if` is refused as on `main` (`can't return`), of one
   value or two; rust doesn't fail internally.
3. Runtime steps for the writing branches (every target) and a `front` refusal test for the
   `return`, in the ticket's two test files.
