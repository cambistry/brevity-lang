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
- After review (2026-12-24, the send-back's three points): a branch's writes and `return` stay its
  function's. The `can't return` check (checkValueIfReturns) runs before the lowering, so a `return`
  in a branch, of one value or two, is refused as on `main`. The minted function takes the writer's
  mark of the function it's lowered in (`__ifof0!` in `@go!`), and is marked `ifOf`: src/effects.js
  checks no name for it and says its branches' writes as the enclosing function's (`'@go' writes
  (k <- …)`, never `__ifof`), in a function, a lambda, and an actor's body (its reach carrying the
  first write's reason).
- A writer's call of several values forwards whole from a function (src/as_check.js `ownForward`):
  `f! = () -> { return step!() }` then `x, y = f!()` replied one value on js and rust (`main` too);
  a writer replying no values, or the actor, still forwards nothing.
- Tests: `__tests__/front/destructure/if_sources.test.js` (the lowered form, in a function and a
  file's body; the count and name refusals), `__tests__/destructure/if_sources.test.js` (each
  target: both branches, typed and untyped slots, braced and else-if branches, named slots, a
  file's body and a class's).
- Filed: `a-class-calling-a-writer-in-its-body-is-not-said-to-write-while-constructing` (on `main`),
  `a-hold-of-an-if-of-calls-of-several-values-fails-at-run-time`,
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
| `@go!`: a branch calling a writer, `x, y = if (c) step!() else pair()` | ✕ \| ✓ | ✕ \| ✓ | ✕ (`re: 5`) \| ✓ |
| `@w!`: a branch setting a cell | not run \| ✓ | not run \| ✓ | not run \| ✓ |
| a writer lambda's body, a branch calling a writer | not run \| ✓ | not run \| ✓ | not run \| ✓ |
| `f! = () -> { return step!() }`, `x, y = f!()` (no `if`) | ✕ \| ✓ | ✓ \| ✓ | ✕ \| ✓ |
| file's body, a branch calling a writer; `Box!`'s; `Own`'s, setting its cell (one script) | ✕ \| ✓ | ✕ (timeout) \| ✓ | ✕ \| ✓ |
| non-`!` `Box`'s body calling the file's writer, `if` or not | refused wrongly, both (filed) | | |

Compile, front end (no target decides it): more names than the `if` replies, a branch of one
value, a name no path replies (each in a function and a file's body), branches of 2 and 3 values:
refused on the branch, naming the `if`; on `main` each said `'y' needs a type`. No `else`: refused
on both. A `return` in a branch (`return 0`, `return 5, 6`): `can't return`, on `main` and the
branch. A writing branch in a handler that isn't a writer: `'@go' writes (step!(…))` / `(k <- …)`,
on both. `main`'s "not run": its script failed at an earlier step. Not probed: a destructure of an `if` in a guard's condition or as an arg (not a
destructure); the deferred path (a branch calling a service), as `main` has no destructure of an
`if` of service calls either; a branch's side effect run once (a function that writes replies
nothing), shown by the lowered form instead: one call, destructured.

## Sent back from review (2026-12-24, second)

Withdrawn from the first send-back: "lower without a function, `if (c) { x, y = pair() } else
{ x, y = other() }`". A branch's binds don't outlive it: that form is `'x' is not defined` on every
target. The rework (9dd5ca1e5: the minted function given its handler's writer mark, `ifOf` in
src/effects.js) answers the first send-back's symptoms on the lowered path; the path itself goes.

**No lowering is needed.** An `if`'s value is its branch's value, and a call's value is its whole
tuple (notes/every-name-is-typed-2026-12-08.md: a call passes its tuple on wherever it stands). So
`if (c) pair() else other()` is a tuple of two, and its destructure is a destructure of a tuple:

```brevity
pair = () -> { return 1, 2 }
other = () -> { return 3, 4 }
@nested = (m Integer) -> {
  x, y = if (m == 0) pair() else other()
  return x + y
}
```

rust takes it apart so on `main` (`re: 7`); js and erlang emit a branch's call as one value and
drop the second.

Before readying again, from `main`:
1. The typer types the `if`'s value by its branches' reply shapes; the destructure's count and
   names are checked against them there, as for a call.
2. The lowered tree marks the `if` as holding a tuple; each codegen emits a branch's call as its
   whole reply where the tree says so (notes/codegen-decides-nothing-2026-12-22.md). No codegen
   decides it.
3. No minted function: `lowerDestructuredIfs`, the `__ifof`/`ifOf` handling (src/validate.js,
   src/effects.js) and the `the 'if'` labels go. The branches stay in their function, so a
   writing branch and a `return` in a branch keep `main`'s rules unchanged.
4. Check `a-hold-of-an-if-of-calls-of-several-values-fails-at-run-time` (`...t = if …`) against
   the same rule; if it's covered, say so and close it with this one.
5. The tests stay as the ticket's: the `front` test now of the `if`'s type and its refusals, the
   runtime steps (writing branches included) on every target.
