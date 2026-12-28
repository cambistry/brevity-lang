---
created: 2026-12-26
commit: https://github.com/cambistry/brevity-lang/compare/main...t/the-js-codegen-sends-every-call-by-its-to
---
# The JavaScript codegen sends every call by its `to`

Split from `the-lowered-tree-names-each-call-s-kind` (its Scope, 2026-12-26). notes/every-call-is-a-message-2026-12-24.md;
notes/codegen-decides-nothing-2026-12-22.md decision 1, its "Where" rule 6.

Once `the-lowered-tree-names-each-call-s-kind` lands, every call node carries `to` (`static` | `value` | `self`) and its
wire op, written once in the front end. src/codegen/javascript/ still sorts calls by its own name sets
and by the call-kind fields `tree_contract.js` lists under `the-lowered-tree-names-each-call-s-kind` (`outerFnCall`,
`outerLevel`, `inheritedCall`, `dependencyNames`, `remoteLayers`, `viaInstance`, …).

## Work

- Each call emitted by its `to` and op; how it is delivered (a self send, a walk up the creation
  chain, a wire send) stays the target's, worked out from the tree.
- The name sets for sorting calls removed, and this target's places under `the-lowered-tree-names-each-call-s-kind` in
  `__tests__/codegen/decides_nothing_allowlist.json` gone (`node scripts/codegen_reads.mjs`).
- A runtime test for each kind where the targets disagreed (`the-lowered-tree-names-each-call-s-kind`'s lists: a callee typed
  `Actor` sent `$new`, a union or nullable receiver's class).

## Decisions (2026-12-27, the user)

- **Calls by `to`, the wire unchanged.** The address's wire spelling is a design of its own
  (notes/wire-addresses-and-tags-2026-12-27.md); this ticket sends the messages it sends today.
- **An enclosing actor's cell is `to` too:** src/call_to.js writes `{ kind: 'static', name, owner }`
  on its read (`Identifier`, `RefRead`) and its write (`OuterSet`), as decision 11 names a cell
  with a function.
- **The split:** a base layer's call and cell to `a-base-layer-s-call-carries-its-to`; a
  subscription, a set on another actor and a value's address to `every-message-carries-its-to`; a
  class's composition to `the-tree-fields-codegen-reads-are-each-decided`. The erlang and rust
  tickets are narrowed alike.

## Done

On `t/the-js-codegen-sends-every-call-by-its-to`. The wire is unchanged: every existing fixture
passes as it was.

- **src/codegen/javascript/** dispatches each call on its `to` and `op`: self (an own or inherited
  function, `isOwnCall`), `class(…)`, an actor of this program (`to.actor`), an enclosing actor's
  function (`to.owner`, delivered up the creation chain at the owner's place in `enclosingChain`;
  an owner that is self, as a param default the file evaluates, is a self call), another
  program's construction (`isRemoteNew`: `to.dep`, or a class through an instance, `to.path`), a
  member a dependency destructures (`to.dep`, `op`), and a value sent `$new`. A cell's or a bind's
  dependency construction reads the same. The name sets for sorting calls are gone
  (`constructorCoercions`, `depWireTargets`, and `actorFnNames`, `actorNames`, `dependencyNames`,
  `destructuredMembers` where they sorted calls).
- **An enclosing actor's cell** is read, written and subscribed to by its `to` (src/call_to.js
  writes it on `Identifier`, `RefRead` and `OuterSet`; contracted, with `front` cases).
- **src/call_to.js fixes:** a class of constructor clauses (`Pair << …`, `Shape = Function()` and
  its clauses) is `static` to its actor, not self; a constructor coercion (`Coerced = Raw as (…)
  -> *{…}`) is `$new` to its dependency's address, not a value.
- **The address's parts:** `to`'s `wire` and `held` are contracted (`Address` in
  src/tree_contract.js), not counted as uncontracted fields.
- **The split** (Decisions): no place left under this ticket in the allowlist.
- The runtime tests for where the targets disagreed exist on every target:
  `__tests__/classes/actor_value.test.js` (`k(args)` is `$new` to an `Actor` value) and
  `__tests__/classes/receiver_class.test.js` (a union's and a nullable receiver's class).

### Probed

A script of each shape, run on js and erlang, on the branch and on `main` (a scratch worktree).

| Shape | main js | branch js | main erlang | branch erlang |
|---|---|---|---|---|
| own call (`helper(2)`) | 3 | 3 | 3 | 3 |
| `Pair(4)`, `Pair("x")` (clauses), `Shape(3)` (`Function()`) | 4, 0, 9 | 4, 0, 9 | 4, 0, 9 | 4, 0, 9 |
| a lambda calling an own function | 8 | 8 | 8 | 8 |
| a public class's own function (`w.f()`) | 10 | 10 | 10 | 10 |
| a nested class's instance: `@f()` + `helper(1)` | 12 | 12 | error | error |
| the same, from a lambda reading `k`, `total` | 13 | 13 | error | error |
| the same, writing `k`, `total` | 13, 2 | 13, 2 | error | error |

The erlang errors are `main`'s too: filed as
`erlang-a-nested-class-s-instance-can-t-reach-its-enclosing-actors` (Exterminate). Rust wasn't
probed: its codegen is unchanged, and the full suite runs it on the branch's tree. Not probed: a
class a dependency destructures, constructed bare (noted on `every-message-carries-its-to`).
