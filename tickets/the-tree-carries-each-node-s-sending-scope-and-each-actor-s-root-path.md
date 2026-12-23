---
created: 2026-12-23
---
# The tree carries each node's sending scope and each actor's root path

Left by the review of `the-lowered-tree-names-each-function-value-s-arm` (2026-12-23;
notes/function-value-arms-2026-12-23.md, notes/codegen-decides-nothing-2026-12-22.md).

- **The sending scope is a WeakMap.** `SEND_FROM` (src/fn_arms.js) is set in the front end and
  read by codegen through `sendFromOf`/`hasSendScope`, out of sight of the tree's contract and
  the codegen-reads inventory. Put it on the node, a contract field with its `front` test.
- **`at` is on more kinds than the contract names.** `nameFnArms` writes `at` on `closure_ref`,
  `FnRef` and `FnAddress` nodes as well as `Function`; only `Function.at` is in the contract, and
  `contracted()` matches by field name, so the others' reads pass unchecked. List each kind, each
  with a `front` test.
- **A singleton's root path is computed in codegen.** `singletonPaths`
  (src/codegen/class_sites.js) builds it from `cellToken`, and erlang's `bv_rooted_pid_` rows read
  it. The arm table names a row's actor but not that actor's root path. Decide it in the front end
  (on the actor, or in the table), and have the targets' routing (js `_callRooted(…, within)`,
  erlang `bv_rooted_at_`) read it.
