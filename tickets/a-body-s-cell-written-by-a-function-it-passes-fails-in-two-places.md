---
created: 2026-12-29
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-body-s-cell-written-by-a-function-it-passes-fails-in-two-places
---
# Fix: a body's cell written by a function it passes fails in two places

Problem:

```brevity
fire! = (f () => ()) -> { f() }
K = () -> *{
  @go! = {
    m *Integer = 0
    fire!(() -> { m <- 7 })
    return m
  }
}
kk = K()
@inClass! = { return kk.go!() }
@byRef! = {
  m *Integer = 0
  f! = { m <- 1 }
  fire!(&f!)
  return m
}
```

| | js | erlang | rust |
|---|---|---|---|
| `inClass!` | refused, "a body ending on 'm' reached js codegen with no tail" | refused, "lambda '_lambda_0' ending on a set of 'm' reached erlang codegen with no tail" | `7`, right |
| `byRef!` | `1`, right | error | `1`, right |

## Expect

1. **`inClass!` replies `7` on every target:** the front end gives the lambda's body its tail in a class's
   handler as in a file's.
2. **`byRef!` replies `1` on erlang.** The handler passes an Erlang `fun` in a `{bv_arg, …}` to
   `self_send(<<"~fire!">>…)`, which fails as it runs. With `g! = () -> { m <- 1 }` and with `g.` the same.

Tests: each in `__tests__/functions/body_cell_written_by_a_passed_function.test.js`, every target.

## Merged from

- `a-class-s-handler-cell-written-by-a-lambda-it-passes-is-tested`
- `a-body-s-cell-written-by-a-local-function-passed-by-reference-is-tested`

Each holds its own history, probes and send-backs. What is listed above was rechecked on `main`
(6e6837d42, 2026-12-29), but where it says otherwise.

## Done

On `t/a-function-value-reaches-the-function-it-names`, this child's commit, on `main` 45ea535e2.

1. **`inClass!` replies `7`.** A lambda given to a `=>` param is settled as a writer's body
   (src/effects.js `settleWritingSlot`), and that needs the callee's params. From a class, the effects
   pass looked only among the class's own functions, so the file's `fire!` gave none. A name the actor
   doesn't have is now looked for in the actors enclosing it, the file's last, as the call reaches it
   (`calleeParams`, `outerActor`). The lambda then ends as one in the file does, and js and erlang have
   its tail.
2. **`byRef!` replies `1` on erlang.** A local function that writes the body's cells stays a fun, and
   one passed by reference goes as that fun. A call through a param sent it to `self_send`, which takes
   an address. Now the call calls a fun, and sends any other value (an address, a held `{bv_dyn, …}`)
   as before (erlang/expressions.js `genErlLambdaVarCallBody`).
3. **`g. = () -> { m <- 3 }`, passed, replies `3`.** A function bound to a silent name had no
   `returnType`, so js read it as a body that should reply and found no tail. The front end now marks
   it `.`, as one declared `-> .` is (src/type_infer.js `lowerBodyValues`, which treats the name as
   silent already).

Tests: `__tests__/functions/body_cell_written_by_a_passed_function.test.js`: `inClass!`, `inFile!`,
`byRef!`, `g!` and `g.` by reference, on every target.

### Probed

On the branch before this child (1fb889334) → with it:

| | js | erlang | rust |
|---|---|---|---|
| `inClass!` | no tail → `7` | no tail → `7` | `7` → `7` |
| `byRef!` | `1` → `1` | `error` → `1` | `1` → `1` |
| `g.` by reference | no tail → `3` | not reached (`byRef!` failed first) → `3` | `3` → `3` |

## Sent back from review (2026-12-30)

Reviewed at d18fc84d4. Right on all three targets: the lambda in an inner `actor`, a nested `fire!`
in a class, a positional arg through the param.

```brevity
K = () -> *{
  @byRef! = { m *Integer = 0; f! = { m <- 1 }; fire!(&f!); return m }
}
kk = K()
@kByRef! = { return kk.byRef!() }
fireN! = (f (n: Integer) => ()) -> { f(n: 5) }
@nm! = { m *Integer = 0; f! = (n: Integer) -> { m <- n }; fireN!(&f!); return m }
```

| Shape | main js / erlang / rust | branch js / erlang / rust |
|---|---|---|
| `kByRef!` (the ticket's shape in a class) | 1 / error / — | 1 / **0** / 1 |
| `nm!` (a named arg through the param) | 5 / error / — | 5 / error / 5 |

In a class erlang replies 0, silently: the fun is presumably called in the file's process, not the
instance's. The direct call drops a `NamedArgsBag` (`.filter(a => a.type !== 'NamedArgsBag')`).

1. A class's local writer passed by reference writes the instance's cell on erlang.
2. The direct call passes named args.
3. Both in the test, every target.

## Done again (2026-12-30)

A fixup of this child's commit on `t/a-function-value-reaches-the-function-it-names` (fd702d224).

1. **A class's local writer passed by reference writes the instance's cell, on erlang.** A local
   function bound to a name took no account of the body's cells it writes (`erlLambdaUsesOuterRefs`
   without `refVars`, src/codegen/erlang/statements.js), so it was made an erlang fun, run in the
   file's process when the file's function called it. It is its address, as a lambda given in place
   is, its arm run in the instance: `kByRef!` replies `8`.
2. **The direct call passes named args** (erlang): a fun is called with its positional args, then its
   named ones in the order the param's type declares them, whatever order they're written in.
3. **Found writing the test for 2: a lambda that writes a cell param** (`bump! = (x *Integer) -> { f! = … x <- … }`, given `*m`) wrote nowhere on erlang and rust (`0`):
   - the front end captured `x` by value; a cell param's capture is by its cell, and `given`, the
     cell its caller gave (src/captures.js, contracted on `Capture`);
   - erlang: a fun written in a fun takes the enclosing one's cell params, reached by the key each
     was passed (`outerRefs`, genFunctionLiteral);
   - rust: a construction keeps the given cell's key with the capture (from the inliner's
     `refParamCells`), and the arm reads and writes `refs` under it (`cellKeys`: `storeInsert`, a
     `RefRead`).
4. Tests: `kByRef!`, `named!` and `throughParam!` in the test's second describe, every target;
   `front`: the given capture (`captures`, the contract).

Structure: erlang's own set of cell params (`refParams`, from each param's `ref`) predates this and
is extended, not a new copy; rust reads `given`.

### Probed

| Shape | js | erlang | rust | browser |
|---|---|---|---|---|
| `kByRef!` (a class's `f!` passed by reference) | `8` | `8` (was `0`) | `8` | `8` |
| `named!` (`f(n: 5)` through the param) | `5` | `5` (was error) | `5` | `5` |
| `throughParam!` (`f(n: 5, a: 1)`, the lambda writing `x`, given `*m` at 1) | `52` | `52` (unwritten: `0` from 0) | `52` (unwritten: `0` from 0) | `52` |
| front 6007, js 5113, functions/ref/closures/lambda/cam tests 4223 off js | pass | pass | pass | pass |
