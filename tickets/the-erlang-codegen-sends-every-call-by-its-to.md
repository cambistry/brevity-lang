---
created: 2026-12-26
commit: https://github.com/cambistry/brevity-lang/compare/main...t/the-erlang-codegen-sends-every-call-by-its-to
---
# The Erlang codegen sends every call by its `to`

Split from `the-lowered-tree-names-each-call-s-kind` (its Scope, 2026-12-26). notes/every-call-is-a-message-2026-12-24.md;
notes/codegen-decides-nothing-2026-12-22.md decision 1, its "Where" rule 6.

Once `the-lowered-tree-names-each-call-s-kind` lands, every call node carries `to` (`static` | `value` | `self`) and its
wire op, written once in the front end. src/codegen/erlang/ still sorts calls by its own name sets
and by the call-kind fields `tree_contract.js` lists under `the-lowered-tree-names-each-call-s-kind` (`outerFnCall`,
`outerLevel`, `inheritedCall`, `dependencyNames`, `remoteLayers`, `viaInstance`, …).

## Work

- Each call emitted by its `to` and op; how it is delivered (a self send, a walk up the creation
  chain, a wire send) stays the target's, worked out from the tree.
- The name sets for sorting calls removed, and this target's places under `the-lowered-tree-names-each-call-s-kind` in
  `__tests__/codegen/decides_nothing_allowlist.json` gone (`node scripts/codegen_reads.mjs`).
- A runtime test for each kind where the targets disagreed (`the-lowered-tree-names-each-call-s-kind`'s lists: a callee typed
  `Actor` sent `$new`, a union or nullable receiver's class).

## Scope narrowed (2026-12-27, the user)

This ticket is calls, and reads and writes of an enclosing actor's cell, by their `to`. Its
places that aren't calls went to their own tickets in `src/tree_contract.js` and the allowlist:
a class block's base layer to `a-base-layer-s-call-carries-its-to`; a subscription, a set on
another actor and a sub-service as a value to `every-message-carries-its-to`; a class's
composition (inherited members, remote layers, births, `localObject`, `dependencyTypes`,
`isClass`, `home`, `wireTarget`) to `the-tree-fields-codegen-reads-are-each-decided`.

## Done

On `t/the-erlang-codegen-sends-every-call-by-its-to`. The wire is unchanged: every fixture passes
as it was.

- **src/codegen/erlang/** emits each call by its `to` and `op`, as the js target does: self
  (`isSelfCall`: `to.kind` self, no name), an enclosing actor's function (`isOutside`, the
  predicate exported from src/call_to.js and shared; `upTo`, its owner's place in
  `enclosingChain` from the actor being generated, throwing for an owner off the chain),
  another program's construction (`isRemoteNew`, `erlRemoteNewTo`: `to.dep`'s wire, or a class
  through an instance by `to.path`), a member a dependency destructures (`isMemberCall`,
  `to.wire` and `op`), and a value sent `$new` (`to.kind` value, `op` `$new`). A cell's, a
  bind's, a typed bind's and a held name's dependency construction read the same.
- **An enclosing actor's cell** is read, written and subscribed to by its `to` (`bv_outer_get_`,
  `outer_self_send`, `bv_outer_subscribe_` at `upTo`).
- **A class's call on a file dependency** is made by the file actor, as before
  (`bv_outer_call_`), decided from `to.dep` and the actor being generated: a shadowing local
  never gets `to.dep`, so the front end's `outerCall` adds nothing. No codegen reads `outerCall`:
  it leaves `UNCONTRACTED` (src/tree_contract.js), kept for `hasOuterReads`.
- **The name sets for sorting calls** are gone from the Erlang codegen: `constructorCoercions`,
  and `actorFnNames`, `dependencyNames` and `destructuredMembers` where they sorted calls. They
  stay where they name a function value (`&f`, a map's function), a dependency as a value, or a
  destructured member as a value: not calls.
- **A param default** the file evaluates for a class is sent up as before (`outer_self_send(1, …)`):
  js treats its owner as self, Erlang runs it where it always has.
- **The allowlist** is rewritten (`node scripts/codegen_reads.mjs --write`): no place is left
  under this ticket. The base cell's four `outerClass` reads (`bv_base_get_`, `bv_base_set_`)
  go to `a-base-layer-s-call-carries-its-to`, as js's did. `CALL_KIND` names the rust ticket.
- The runtime tests for where the targets disagreed are the js ticket's, on every target:
  `__tests__/classes/actor_value.test.js`, `__tests__/classes/receiver_class.test.js`.

### Probed

Built and sent messages (a runner script, no jest), js and erlang, on `main` and the branch: the
same replies in all four.

| Shape | reply |
|---|---|
| own call `helper(2)` | `re: 4` |
| a class's bind of a file function, `@twice`, its own function, a lambda of both, a file cell read, written (`total <- …`), calls in a List | `re: [20, 8, 6, 14, 0, 5, [2, 7]]` |
| an `Actor` value sent `$new` (`k Actor = W; k(7)`) | `re: 1` |
| a param default calling a file function (`b Integer = helper(a)`) | `re: [3, 6]` |
| a class's destructure of a file function; a lambda's typed bind and destructure of them | `re: [9, 9]` |
| a class block's function, `C::h()` and `class::h()` | `re: 8` |

Not probed by hand: a dependency's construction and destructured members (no remotes in a probe
script); the full suite's fixtures cover them on every target. Rust: its codegen is unchanged.
