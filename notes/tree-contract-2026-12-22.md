# The tree's contract (2026-12-22)

Builds on `front-end-tests-2026-12-22.md` (decisions 3 and 6) and
`codegen-decides-nothing-2026-12-22.md` (decisions 2 and 6). Taken with the user, 2026-12-22.

## Decision

1. **The contract is data,** `src/tree_contract.js`: for each node kind, the fields codegen may
   read beside the parser's structure, each naming the `front` test that holds it.
2. **It starts with the bind alone.** `Assign`: its binding (`declares`, or for a rebind
   `binding`, the pointer every read carries), that binding's `ty` as its type, and `declared`, a
   type written. Nothing else enters as it stands.
3. **No field enters without a reason.** The fields front-end passes set that codegen reads today
   are improvised, many of them a codegen deciding a rule from scattered hints. Each is listed
   uncontracted, under a ticket: the restructure that replaces it (its replacement designed
   there), or one investigation that decides it (a rule to lower, structure, a name colliding with
   a non-tree object, or one to drop).
4. **The check joins by field name.** A field a pass sets (an assignment, a `defineProperty`, an
   object literal's key) that codegen reads, not called, is contracted or listed. Structure is
   what the parser builds a node with (a key of ast.js's constructors and the parser's node
   literals); a field the parser sets on a node it has built (`singletonOf`, `membersOf`) is its
   own lowering, and counted as a pass's. A listed one codegen no longer reads is taken off. Each
   codegen read of a listed field is a place on the inventory's allowlist. A rule lowered leaves the list and
   the allowlist, and enters the contract, in one change.
5. **The printer shows every contract field:** a change to the field changes the printed line,
   checked per field.

## Reasons

- Contracting every field set today (the alternative) would make improvised fields the rule, and
  test now what the Queued restructures replace.
- A name join can't see a node's kind, and passes and codegen share names with non-tree objects.
  Listing a collision under a ticket keeps the check strict until it is sorted.

## Open

- A field set by a computed key (`n[k] = …`, `{ [k]: v }`) is not found by the scan
  (`the-tree-fields-codegen-reads-are-each-decided`).
- Structure is told by name alone: a field the parser builds a node with and a pass also sets
  (`cell`, `supertype`, `defaultValue`, `optional`) passes as structure, though a pass may set it
  on another kind of node (the same ticket).
