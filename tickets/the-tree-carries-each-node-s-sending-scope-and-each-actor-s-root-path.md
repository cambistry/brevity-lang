---
created: 2026-12-23
commit: https://github.com/cambistry/brevity-lang/compare/main...t/the-tree-carries-each-node-s-sending-scope-and-each-actor-s-root-path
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

## Done

1. **The sending scope is on the node,** `sendFrom` (src/fn_arms.js; not enumerable, as the
   WeakMap held it: a copy made after the pass isn't one it reached), `''` for the actor's own
   code. `sendFromOf` and `hasSendScope` read it in src/codegen/send_scopes.js, so codegen's reads
   are in sight of the inventory. In the contract under a kind of its own, `'*'` (any node, as it's
   on every statement and expression), printed by `printScope` (`__tests__/front/helpers.js`)
   so no kind's line changes; the contract test's printer check uses it for a `'*'` field.
   **A default taken** (not central design: the contract's own bookkeeping): the `'*'` entry.
2. **`at` on each kind it's written on,** each contracted with its printer and a front case:
   `FnRef` and `FnAddress` (a hidden overload as a value, a reference and given to a type's
   construction), `closure_ref` (a `{{ }}` hole), and `FunctionDecl` (the function lifted for
   either), beside `Function`'s.
3. **A singleton's root path is the front end's:** `rootPath` on its actor (src/root_paths.js
   `nameRootPaths`, run after flattening; `pathIn` and `classToken` moved there from
   src/codegen/class_sites.js, which imports them). Erlang's `bv_rooted_pid_` rows read it, and
   `singletonPaths` is gone. **A default taken, to confirm:** js's routing (`#_heldAt`, which
   `_callRooted` walks) finds each held singleton by its address under its holder, not from the
   root, so it reads the actor's `cellToken` (`':' + cellToken`, which `selfAddress` rebuilt in
   codegen) and needs no root path. Contracted as `Actor.rootPath`, with its front case (none for a
   singleton declared in an instance body).

The allowlist (`__tests__/codegen/decides_nothing_allowlist.json`) lost the five places these
moved out of codegen. `__tests__/syntax/mutation.test.js` gains an accepted equivalence: the new
front cases shift seed 1's sample onto a mutant that deletes a clause head's type
(`(a, b Integer)` beside `0 -> …`), which `lowerClauseList` gives the type the group's other heads
share: the same tree, on `main` too.

### Probed

Generated code compared, `main` (fc8cef262) and the branch, js, erlang and rust: nested
singletons with a function value handed out (`~outer:~inner`), a singleton in an instance body, a
public one, a hidden overload as a reference and as an address, a hole, a lambda at the actor's
level and in an `over`. Byte-identical on every target, the rooted rows (`bv_rooted_pid_(<<"~outer:~inner">>)`)
and held keys (`":~inner"`) among them. Not probed beyond that: the wire is unchanged by
construction, and the full suite runs every fixture.

## Accepted in review (2026-12-28)

- **Confirmed: js reads `cellToken`, not `rootPath`.** Its routing walks from holder to holder, so
  each held singleton's own token is all it needs, and the front end sets that too.
- **The generated code isn't byte-identical in one case, and the branch is right there.** An
  inherited function that builds its own class (`@copy = { c = class(n + 1); return c.get() }` in
  `Box`, run by a `Sub`; `__tests__/self/class_inherited.test.js`) sent its requests to the new
  instance from the bare instance on `main`, on every target; on the branch, from `:copy`, as
  notes/from-names-the-sending-scope-2026-11-29.md has it. `renameHidden` (src/base_layers.js)
  copies nodes after the pass and keeps their hidden properties, `sendFrom` among them, which the
  WeakMap's entry wasn't: so src/fn_arms.js's "a copy made after it isn't one the pass reached"
  doesn't hold for such a copy. The replies, and the `fr` an outside service sees, are the same on
  both. No test names it.
- Compared: every source in `__tests__` and `kanban` that compiles on its own (about 1,200 a target),
  js, erlang and rust; that one case is the only difference.
