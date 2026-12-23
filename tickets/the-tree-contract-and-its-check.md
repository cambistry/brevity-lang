---
created: 2026-12-22
assigned: Chriss-Mac-mini
commit: https://github.com/cambistry/brevity-lang/compare/main...t/the-tree-contract-and-its-check
---
# The tree's contract, and its check

notes/front-end-tests-2026-12-22.md decisions 3 and 6; notes/codegen-decides-nothing-2026-12-22.md
decision 6.

## Want

- The contract as data: for each node kind, the fields codegen may read. It starts with what the
  front end decides today, and each restructure ticket adds its fields.
- A check that every node kind and contract field has a `front` test; one added without fails.
- Its relation to the inventory (`scripts/codegen_reads.mjs`, its allowlist): the allowlist is what
  codegen still decides, the contract what it may read. One check of both where they meet (a codegen
  read of a field outside the contract and off the allowlist fails), so a lowered rule leaves the
  allowlist and enters the contract in one change.

## Decisions

- **The contract starts with the bind alone** (the user, 2026-12-22, option A): `Assign`, its
  type (its binding's `ty`) and `declared`. Option B (an entry for every field set today) was
  passed over: it would make improvised fields the rule.
- **No field enters the contract without a reason** (the user, 2026-12-22). The ~50 fields
  front-end passes set that codegen reads (`plover`, `wireTag`, `outer*`, `singletonOf`,
  `membersOf`, `blockParent`, `remoteLayers`, `launched`, `waits`, `overloadMode`,
  `ploverAddress`, …) are sorted here:
  - one a Queued ticket replaces is allowlisted under it, never contracted; its replacement is
    designed there;
  - every other is allowlisted under one investigation ticket, filed here, which decides each:
    a rule codegen shouldn't decide (to a restructure, designed properly), structure, or one to
    drop. None is contracted as it stands.
  The check lists them all: a codegen read of one passes only by an allowlist row naming its
  ticket.
- A bind's type in the contract is its binding's `ty` (codegen-decides-nothing decision 2); the
  bind node has no `ty`, and codegen's reads of `typeNameEnc` stay on the allowlist under
  `ty-is-the-one-type-field`. The printer reads the binding's `ty`.
- The join is by field name: a codegen read can't show its node's kind.
- Each contract field names its `front` test; the check finds the test, and that the printer
  shows the field.

## Done

- **The contract** (`src/tree_contract.js`, notes/tree-contract-2026-12-22.md): `Assign`'s
  `declares`, `binding` (a rebind's: names.js points a rebind to the binding it rebinds, as it
  points a read) and `declared`; `Binding`'s `ty`. Each names its `front` test (`bind.test.js`).
  The printer reads the bind's type from its binding's `ty`, not `typeNameEnc`.
- **The sort** (`UNCONTRACTED`): 117 fields, each under a ticket. `the-lowered-tree-names-each-call-s-kind`
  takes the call-routing fields (`outer*`, `inherited*`, `plover`, `wireTarget`, `via*`,
  `remote*`, … 342 reads); `the-lowered-tree-carries-each-slot-s-wire-tag` `wireTag`;
  `one-answer-to-what-a-call-replies` `forwardFields`, `replyShape`, `replyOrSelf`, `replyTy`;
  `a-typed-bind-of-a-held-actor-is-lowered-once` `desc`, `soleValue`;
  `codegen-reads-a-param-s-and-a-bind-s-type-from-its-binding` `decl`, `lambdaParam`. The rest,
  72 (647 reads, collisions among them: `ast`, `t`, `f`, `message`), under
  `the-tree-fields-codegen-reads-are-each-decided`, filed at the top of To Do.
- **The join:** the scanner finds the fields passes set (`treeFields`: an assignment, a
  `defineProperty`, an object literal's key, less structure and the type fields) and counts each
  codegen read of a listed one, not called, as a `read:<field>` place: the allowlist grows by 636
  rows (913 in all). Structure is what the parser builds a node with, the keys of the parser's
  modules' object literals (ast.js's constructors, its node literals); a field the parser sets on a
  node it built is its own lowering, found as a pass's. That finds 14 more, all under
  `the-tree-fields-codegen-reads-are-each-decided` (no Queued ticket replaces them): the class
  block's `singletonOf`, `membersOf`, `membersClass`, `enclosing`; `cellGetter`, `bareName`,
  `owner`, `ownerTokens`, `sourceName`, `interfaceDoc`, `instanceTypes`, `__types`, `__protected`;
  `message` (a collision: errors' message). 83 rows, 183 reads.
- **The check** (`__tests__/front/contract.test.js`): each contract field's test exists; the
  printer shows each (a change to the field changes the line, a case per field, the cases matched
  to the contract); every field a pass sets that codegen reads is contracted or listed; the list
  holds none codegen doesn't read, none contracted, each under a slug. Scan tests for `read:` and
  `treeFields` in `__tests__/codegen/decides_nothing.test.js`.
- **Not found by the scan** (the note's Open, both in `the-tree-fields-codegen-reads-are-each-decided`):
  a field set by a computed key; a field the parser builds a node with that a pass also sets,
  perhaps on another kind of node (`cell` on a pass's `CellNotify`, `defaultValue` set by
  type_defaults.js, `supertype` renamed by singleton_classes.js, `optional`), which passes as
  structure by name.
- **Sent back (2026-12-22), answered:** parser-set decided fields escaped the check. Structure is
  narrowed as above; the reviewer's plant (`probeNew(a) { return a.singletonOf ?? a.membersOf; }`
  in `src/codegen/rust/statements.js`) is caught: two `over` places, `decides_nothing.test.js` red.
  Scan test: a field the parser sets on a built node, and one both it and a pass set.

### Probed

No compiler module changes: `src/tree_contract.js` is read by the scanner and the tests alone
(`grep -rl tree_contract src` finds only itself), and the printer is a test helper. Generated
code is therefore identical to `main` on every target; nothing compiled or run.

| Shape | front | js | erlang | rust | browser |
|---|---|---|---|---|---|
| `bind.test.js` (binds in a body, at file level; a rebind) | green | n/a | n/a | n/a | n/a |
| `contract.test.js` | green | n/a | n/a | n/a | n/a |
| `decides_nothing.test.js` (inventory, scan) | n/a | green | green | green | green |
| the reviewer's plant, `a.singletonOf ?? a.membersOf` in rust codegen | n/a | `main`: no check; branch: caught (2 `over`) | | | |

Tested as a test-only branch: those files on each project that runs them.
