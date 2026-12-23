---
created: 2026-12-22
assigned: Chriss-Mac-mini
---
# The lowered tree names each function value's arm

notes/codegen-decides-nothing-2026-12-22.md decisions 1 and 5, for addresses. Depends on `codegen-decides-nothing-inventory-and-its-check`
(the node's shape, the user's to decide).

Which arm a function value's address names, and whose it is (this actor's, one under it, the
file's), is resolved in each runtime by its own logic: js `_armOf`, `_sel`, `#dispatch`,
`_localFn`, `_callRooted`; erlang `bv_lambda_arm_`, `bv_fn_op_`, `bv_rooted_send_`; rust
`bv_lambda_arm`, `bv_rooted_call`, `bv_own_at`. Three Accepted branches each added a fourth way
and are parked on it (Exterminate, `blocked: design`):
`a-class-s-function-giving-a-lambda-to-the-file-s-function-errors-on-js-and-erlang`,
`a-class-s-writing-lambda-given-to-the-file-s-function-errors`,
`a-call-through-a-function-value-of-an-actor-nested-in-an-inner-actor-errors-on-js-and-erlang`.

## Work

- One table of the file's function values (address at its root path, arm, owning actor), built
  once in the front end (notes/addresses-are-rooted-at-the-file-2026-12-19.md) and emitted to
  each target as data.
- Each runtime's routing reads the table: no target decides an arm by its own rules.
- The three parked branches' tests pass on it; those tickets closed into this one or rebuilt small.

## Tests (notes/front-end-tests-2026-12-22.md)

- The rule this ticket lowers is tested in `front`, against the tree's contract: the fields it adds
  to the contract (`the-tree-contract-and-its-check`) each with a `front` test, its refusals there.
- Its end-to-end tests narrowed to rendering cases: one per node kind and field value, per target,
  built from source. A shape that only re-checks the rule in a target is dropped once `front` holds it.

## Decisions

2026-12-23, with the user, on the node proposed in notes/codegen-decides-nothing-2026-12-22.md
"Open". Item 1 is structural, the user deferring to this ticket's view; 2 and 3 the user's.

1. **The nodes and the table.**
   - `FnAddress { at, ty }`: a function value that captures nothing (a named function, a lambda
     with no captures). `Closure { site, fn, captures, ty }` (`a-closure-construction-is-one-node`)
     for one that captures; its `site` is an `at`. No `arm` index on either: rows are keyed by `at`.
   - One table, built in the front end after the typer: `ast.arms: [{ at, owner, op, fn, ty }]`,
     `owner` the actor or class whose arm answers, `fn` the body each target emits as the arm's
     handler. `markSendScopes`' addresses written into it, not into WeakMaps (`LAMBDA_AT`,
     `LAMBDA_OWNER`).
   - Each target emits the table as data and routes by it; none keeps a map of its own (js
     `arms`/`_sel`/`_lambdaArm`, erlang `bv_lambda_arm_`, rust `bv_lambda_arm`).
2. **An arm's op is its path,** relative to its owner: `two:@0`, `two:@0:@0`, `~adder`,
   `~adder:@0`; a class's `get:@0`. No separate `@N` selector: `nextLambdaNumber`,
   `ctx.lambdaCounter` and `reserveClosureSelectors` go, and a lifted `{{ }}` hole
   (src/extract_passes.js, today an actor function `@N`) is the arm at its hole's path.
   - **The `@` stays in the path.** It marks a function written there (`:g:@0`, counted per
     scope in source order, as `markSendScopes` counts today) against a run-time id: an
     instance's (`:~Box:1`) and a construction's (`#<:lamWritten:@0:1>`). Without it
     `:lamWritten:0:1` is either lambda 0's first construction or a lambda inside it.
   - Why: on `main` the three targets number one program's arms three ways (scratch, 2026-12-23:
     Box's `:get:@0` is `@0` on js and erlang, `@5` on rust; the file's `:mk:inc` `@0` on js and
     rust, `@1` on erlang), by each one's emission order, not source order.
3. **Paths are resolved at run time; types never are.** A path's run-time parts are wildcards: an
   instance token in front (`:~Box:1`, the held actor found by prefix, as today) and a
   construction id last. What is left is matched to its owner's row. Every row's `ty` is set by
   the front end; resolving a path picks a row and makes or infers no type, and no target fills a
   type slot.

Next: the branch, from `main`; nothing done yet.
