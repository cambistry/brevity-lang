---
created: 2026-12-22
assigned: Chriss-Mac-mini
commit: https://github.com/cambistry/brevity-lang/compare/main...t/the-lowered-tree-names-each-function-value-s-arm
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

## Done

Design: notes/function-value-arms-2026-12-23.md.

- **The table** (decision 1): `nameFnArms` (src/fn_arms.js) runs in the front end after the typer,
  in place of each target's `markSendScopes`. It writes each function value's `at` on its node and
  a row of `ast.arms`, `{ at, actor, op, fn, ty }`. The row's field is `actor`, not `owner`:
  `owner` is a type declaration's field already, and the contract keys fields by name. js `arms`,
  erlang `bv_lambda_arm_` and rust `bv_lambda_arm` are emitted from those rows
  (`lambdaArmRows`/`lambdaArms`, src/codegen/send_scopes.js). The `LAMBDA_AT`/`LAMBDA_OWNER`
  WeakMaps are gone.
- **Ops are paths** (decision 2): every target's lambda arm is `armOf(node)`, its path.
  `nextLambdaNumber`, `ctx.lambdaCounter`, `reserveClosureSelectors` and
  src/codegen/lambda_numbers.js are gone. A target's internal `_lambda_N` is the row's index
  (`lambdaIdent`); an overload's capture name is `overloadIdent`. A hole's lifted function is
  named for its path (`@template:@0`, at an actor's level `@0:@0`), and a name holding `:` is one
  whole wire token (src/codegen/wire_labels.js).
- **Types** (decision 3): every row has its type, and one without is a compile error. The typer
  types each clause of a group (src/typing.js `lambda`), and a lifted function's row is typed as
  its value (`fnValueForm`).
- **Every lambda value is its rooted address** on js and erlang, as on rust; the local dispatch
  key form (`wire: false`) is gone. That fixes a class's lambda given to the file's function.
- **The parked branches' tests**, all passing on the three targets:
  `classes/lambda_to_outer_function`, `functions/class_fn_value_to_the_file`, and
  `cam/rooted_addresses`' describe "a function value of an actor nested in an inner actor,
  called". What they needed beyond the table:
  - a singleton's class at its cell's token, decided in the front end (`cellToken`,
    `nameClassCells`; rust's `#<:~Outer_singleton:…>` fault);
  - its root path from `class_sites.js` (`singletonPaths`) for erlang's `bv_rooted_pid_`;
  - js `_callRooted` delivering into an actor under the one it reaches (`within`);
  - erlang delivering to the actor under us before passing up, and its wait for a reply from
    `outer_self_send` answering a call back into us (`bv_up_await_`).
  Their tickets (`a-class-s-function-giving-a-lambda-to-the-file-s-function-errors-on-js-and-erlang`,
  `a-class-s-writing-lambda-given-to-the-file-s-function-errors`,
  `a-call-through-a-function-value-of-an-actor-nested-in-an-inner-actor-errors-on-js-and-erlang`)
  can close into this one: closing them is the user's move.
- **Two classes' lambdas with one path** (`get:f` in two classes): erlang's check for an overload
  compared arms, and took one class's for the other's overload. It compares names now
  (src/codegen/erlang/program.js).
- **Contract:** `Actor.cellToken`, `Function.at` and `Program.arms`, with
  `__tests__/front/addresses/fn_arms.test.js`. The inventory's allowlist only lost places.
- **Filed:** `a-private-function-s-row-joins-the-arm-table` and
  `a-capture-free-lambda-value-is-an-fnaddress-node` (To Do, the two parts of decision 1 not
  built); `a-local-named-function-s-type-settles-its-writes` (Inbox, found here).

### Probed

One script of each shape, run on `main` (7a7073a6b) and the branch: ✓ replies as expected, ✗
errors.

| shape | js main | js branch | erlang main | erlang branch | rust main | rust branch |
|---|---|---|---|---|---|---|
| a handler's lambda to the file's function (control) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| a class's lambdas to the file's function: capture, named arg, local fn by `&g` | ✓ | ✓ | ✗ | ✓ | ✓ | ✓ |
| two classes' lambdas at one path (`same:f`) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| a lambda bound to a typed name | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| a lambda bound to an untyped name | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| in a guard (`if b { return called(…) }`) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| a function's whole value (`return &h`), its address and type | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| that value, called by its holder | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| a lambda inside a lambda, passed to `List.map` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| an inner actor's inner actor's function value, called | ✗ | ✓ | ✗ | ✓ | ✓ | ✓ |
| an overload (`f << …`), each clause | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| a function's `{{ }}` hole, subscribed, replaying after a write | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |

Not probed: a lambda handed out of the file (`a-lambda-an-instance-hands-out-of-the-file-goes-out-unrooted`);
holes in elements (covered by the dom and browser projects in the suite).
