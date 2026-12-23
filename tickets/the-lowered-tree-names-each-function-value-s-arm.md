---
created: 2026-12-22
depends_on: codegen-decides-nothing-inventory-and-its-check, the-tree-contract-and-its-check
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
