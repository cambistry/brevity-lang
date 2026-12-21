---
created: 2026-12-20
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-local-function-written-as-an-expression-that-writes-needn-t-be-named-bang
---
# A local function written as an expression that writes needn't be named `!`

Follow-up of `a-lambda-passed-to-another-actor-is-refused-by-a-reading-param` (accepted
2026-12-20). On `main` (81e3ba5e3) and that branch alike.

```brevity
use S = "./s" as { f (() -> (Integer)) -> (Integer) }
c *Integer = 0
bump! = (x Integer) -> { c <- x }

@lew = () : Integer -> {
  g = () -> bump!(1)
  return S.f(&g)
}
```

Compiles. The same with a braced body (`g = () -> { bump!(1); return 1 }`) is refused: "'g'
writes (bump!(…)), so it must be named 'g!' or 'g.'". Effects checks a local function's name
against its braced body only.

With that ticket, a local function's tag claims what its name says, so `g` goes out
`["%f", { re: [...], writes: false }]`: a function that writes, claimed read-only, which a reading
param of another actor's takes. (On `main` it went out with no claim, and was refused there.)

That ticket made an anonymous function's expression body count for its definer's writes
(`@exprMap` must be `@exprMap!`, the user, 2026-12-20); a named local function's expression body
should be held to its name the same way.

## Want

- `g = () -> bump!(1)` refused as the braced form is, `g!` accepted; its tag then claims
  `writes: true`. A compile-error test, and the tag going out, on every target.

## Done

- src/effects.js `checkLocalFunction`: a local function written as an expression is held to its
  name as a braced one is: `g = () -> bump!(1)` is refused, "'g' writes (bump!(…)), so it must be
  named 'g!' or 'g.'". On `main` its expression wasn't walked: `g` passed, and the handler
  defining it was even told it "never writes".
- src/parser.js, the writer settle pass: a `!` local written as an expression was given an empty
  body, its expression dropped (refused "never writes"; it never ran). Untyped, it's settled as a
  braced body of that one line (a call a statement, the function replying self); typed, it
  returns its value, a final write replying the cell, as `{ c <- x }` does.
- js (src/codegen/javascript/statements.js `genFunctionBodyCode`): a `Reply` in a local
  function's body (a typed `!` one's final write, settled to reply the cell) was skipped, so the
  function replied self. It returns as `return` does. On `main` too, braced:
  `g! = (x Integer) : Integer -> { c <- x }` replied `#<:>` on js, 7 on erlang.
- Tests: `__tests__/functions/bang.test.js` (the refusal); `__tests__/functions/lambda_writes_claim.test.js`
  (`g!` of a call runs it; typed, of a call, of a write and braced, each replies its value).
  Green on js, erlang, rust and browser; the js project green (389 suites).
- The tag of `g!` going out (`writes: true`), the ticket's other want, waits on `&g!` of a body's
  `!` function, refused ("can't be passed by reference yet"): that's
  `a-body-s-writing-local-function-passed-by-reference` (To Do), noted there.

### Probed

Compiled on js, erlang and rust, alike on each (`main` c253f0f49, the branch), and run where
noted (js and erlang, by the tests).

| shape | `main` | branch |
|---|---|---|
| `g = () -> bump!(1)` (the ticket's) | compiles; the handler refused as "never writes" | refused, "'g' writes" |
| `g = () -> { bump!(1); return 1 }` | refused | refused |
| `g = (x Integer) -> c <- x` | refused | refused |
| `g! = () -> bump!(1)`, called | refused, "never writes" | compiles; runs `bump!` (`c` is 4) |
| `g! = () : Integer -> put!(5)` | refused | 5 |
| `g! = (x Integer) : Integer -> c <- x` | compiles, js replies self | 6 |
| `g! = (x Integer) : Integer -> { c <- x }` | js self, erlang 7 | 7 on both |
| `g! = () -> c + 1` (a read) | refused, "never writes" | refused, "returns self, so a final value is discarded" |
| in a class's function, `g = () -> d <- 2` | refused | refused |
| file level, `f! = () -> bump!(1)` | refused, "final value is discarded" | the same: filed `a-file-level-writer-written-as-an-expression-replying-a-writer-s-call-is-refused` |
| `g! = () : Integer -> { put!(1) }` | rust codegen error | the same: filed `rust-a-typed-bang-local-s-braced-tail-value-doesn-t-build` |
| `g! = () : Integer -> bump!(1)` (`bump!` replies self) | refused | compiles: filed `a-writer-s-self-reply-returned-as-a-declared-integer-compiles` (the braced form compiles on `main`) |

Not probed: a `.` local written as an expression (the same check), a lineal body.

## Sent back from review (2026-12-20)

`g = () -> bump!(1)` is refused and `g! = …` runs, every target. A `.` local written as an
expression now compiles, and on rust its write doesn't run:

```brevity
@h! = () -> {
  g. = () -> bump!(13)
  g.()
  return c
}
```

| | main | branch |
|---|---|---|
| `g. = () -> bump!(13)` | refused ("'@h!' never writes") | js 13, erlang 13, rust `c` unchanged |
| `g. = () -> { bump!(11) }` braced | 11, all | 11, all |

The parser's settle pass covers only names ending `!`.

1. Settle a `.` local's expression body as a `!` one's.
2. A runtime test of `g. = () -> bump!(n)` called, every target.

`rust-a-typed-bang-local-s-braced-tail-value-doesn-t-build` (Accepted) relies on this branch's js
`Reply` change and lands after it.

## Note from review of `a-body-s-writing-local-function-passed-by-reference` (2026-12-21)

That ticket (Accepted) makes `&g!` of a body's writing function pass; the tag test of an
expression-written `g!` it took over from here waits on this branch's parser settle pass. Added
to the steps above:

3. Once `a-body-s-writing-local-function-passed-by-reference` is on `main`: a runtime test, every
   target, of `g! = () : Integer -> c <- 3` given as `S.w(&g!)` to another actor, going out
   `['%f', { re: ['Integer'], writes: true }]` and called back, replying 3 (js and erlang do, with
   both branches merged).

### Answered (2026-12-21)

1. **A `.` local written as an expression** (src/parser.js, beside the `!` settle pass) is given
   the body its braced form parses to: the one line, an `ImplicitReturn`, a write its statement.
   It isn't settled, as a braced `.` one isn't. `g. = () -> bump!(13)` runs on every target.
2. **Test** (`functions/lambda_writes_claim.test.js`): `@quietRuns!`, `g. = () -> bump!(13)` called,
   replying 13.
3. **The tag of an expression-written `g!`**, `a-body-s-writing-local-function-passed-by-reference`
   being on `main`: `@exprWriting!`, `g! = () : Integer -> c <- 3` given as `S.w(&g!)`, goes out
   `['%f', { re: ['Integer'], writes: true }]` and, called back, replies 3.

Green on js, erlang, rust and browser (`lambda_writes_claim`, `bang`); the js project green
(10009). Rebased onto `main` (af01473c2), clean; squashed to one commit.

#### Probed (2026-12-21)

Compiled on js, erlang and rust, alike on each; run on all three where a value is shown (a scratch
test; `main` af01473c2 in a scratch worktree).

| shape | `main` | branch |
|---|---|---|
| `g. = () -> bump!(13)` in `@h!`, called (the review's) | refused, "'@h!' never writes" | 13 |
| the same in a reading `@h` | compiles: a write the handler's name hides | refused, "'@h' writes (g.(…))" |
| `g. = (x Integer) -> c <- x`, `g.(21)` | 21 | 21 |
| in a class's function, `g. = () -> d <- 2` | 2 | 2 |
| `g. = () -> c + 1` (a read) in `@h!` | refused, "'@h!' never writes" | the same |
| `g = () -> bump!(1)` | refused, "'@h!' never writes" | refused, "'g' writes" |
