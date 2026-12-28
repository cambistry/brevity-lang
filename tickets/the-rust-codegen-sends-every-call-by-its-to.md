---
created: 2026-12-26
commit: https://github.com/cambistry/brevity-lang/compare/main...t/the-rust-codegen-sends-every-call-by-its-to
---
# The Rust codegen sends every call by its `to`

Split from `the-lowered-tree-names-each-call-s-kind` (its Scope, 2026-12-26). notes/every-call-is-a-message-2026-12-24.md;
notes/codegen-decides-nothing-2026-12-22.md decision 1, its "Where" rule 6.

Once `the-lowered-tree-names-each-call-s-kind` lands, every call node carries `to` (`static` | `value` | `self`) and its
wire op, written once in the front end. src/codegen/rust/ still sorts calls by its own name sets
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

On `t/the-rust-codegen-sends-every-call-by-its-to`, from `main` (the erlang ticket, in Review, is
not on it). The wire is unchanged: every fixture passes as it was.

- **src/codegen/rust/call_to.js** reads `to` for this target: `isSelfCall`, `isOutside`,
  `isActorFnCall` (self or an enclosing actor's function), `upTo` (the owner's place in
  `enclosingChain` from the actor being generated, throwing for one off the chain), `isRemoteNew`
  and `remoteNewTo` (`to.dep`'s wire, or a class through an instance by `to.path`),
  `isMemberCall`, and `outsideOrBase`/`levelOf` for a cell: a class block's base cell
  (`outerBase`) is read at its base as before, level 1.
- **Each call by its `to`:** an enclosing actor's function and cell (`outer_send`, `outer_read`,
  `outer_subscribe` at `upTo`), a dependency's or a coercion's construction (in a body, a typed
  bind, a cell), a class through an instance, a member a dependency destructures (`to.wire`,
  `op`). `constructorCoercions` is gone; `dependencyNames` and `destructuredMembers` no longer
  sort calls (they still name a dependency or a member as a value).
- **`actorFnNames` stays,** as this target's choice of delivery: which functions go by
  `self_send` and which are inlined (a private function in `fnDefs`). An enclosing actor's
  function is added to it by its `to` (`addOuterCalls`), not by `outerFnCall`.
- **The allowlist** is rewritten: no place is left under this ticket. The base cell's
  `outerClass` reads (`bv_base_read_of`, `bv_base_set_of`) go to `a-base-layer-s-call-carries-its-to`,
  as js's and erlang's did.
- **Landing beside the erlang ticket:** each target has its own copy of the `to` predicates
  (js's in its expressions.js, erlang's exported from src/call_to.js on its branch, rust's here).
  They read the tree, they decide nothing; once both land, rust's `isOutside` can import the
  shared one. The allowlist and `CALL_KIND` (src/tree_contract.js: no codegen reads the call-kind
  fields once both land) are settled at landing: `node scripts/codegen_reads.mjs --write`, and
  the call-kind fields leave `UNCONTRACTED`.
- The runtime tests for where the targets disagreed are the js ticket's, on every target.

### Probed

Built and sent messages (a runner script, no jest), rust on `main` and the branch: the same
replies (and the same as js's and erlang's).

| Shape | reply |
|---|---|
| own call `helper(2)` | `re: 4` |
| a class's bind of a file function, `@twice`, its own function, a lambda of both, a file cell read, written, calls in a List | `re: [20, 8, 6, 14, 0, 5, [2, 7]]` |
| an `Actor` value sent `$new` | `re: 1` |
| a param default calling a file function | `re: [3, 6]` |
| a class's destructure of a file function; a lambda's typed bind and destructure of them | `re: [9, 9]` |
| a class block's function, `C::h()` and `class::h()` | `re: 8` |

A class block's base cells (read, written, subscribed, through `$extend`) are the rust project's
tests, which went red when the base cell lost its path and are green on it. Not probed by hand:
a dependency's construction and destructured members; the fixtures cover them.

## Note from review (2026-12-28)

Landing, after `the-erlang-codegen-sends-every-call-by-its-to` (they merge cleanly; the merged
allowlist matches `node scripts/codegen_reads.mjs`). In `src/tree_contract.js`'s `UNCONTRACTED`,
the `CALL_KIND` fields don't all go: `outer`, `outerFnCall`, `viaInstance` and `viaSelector` are
read by no codegen in the combined tree and leave; `outerLevel` (js's `levelOf`, a base cell's
fallback) and `outerClass` (6 reads) are still read, and move to `BASE`
(`a-base-layer-s-call-carries-its-to`). Then `node scripts/codegen_reads.mjs --write`.
