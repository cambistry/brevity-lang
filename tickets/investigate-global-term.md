---
created: 2026-12-08
---
# Investigate and design `global term …`

From the design talk of 2026-12-08 that settled `term` (`rename-type-to-value`). A design ticket:
its output is a note and the tickets that follow, no code.

Expect: a `global` modifier on a term's declaration, its details to design:

```brevity
term Point(x Integer, y Integer)        \ scoped to the file that declares it
global term Lines(Text)                 \ hoisted: "we all agree on this terminology"
```

## The idea (the user)

- A term that crosses nodes must be agreed by both ends: a value travels as itself, where an actor
  travels as its address and answers for itself.
- **Identical peers** (one app on two nodes) need nothing more than the declaration in the actor's
  own file: the same term at the same place in each tree. The two actors negotiate the agreement
  directly, their shapes compared when they meet. A term is named relative to a peer or
  application root, never globally in opre.
- **Dissimilar peers** agree on a location in each: a term hoists out of its file and claims a
  slot in the application's namespace, beside its file paths, as `HTML`, `File` and `Dir` sit at
  the host's. `global` marks the hoist.

This revisits "Types across nodes" in `notes/peers-and-types-2026-12-07.md` (an application
namespace registered with the opre host, `Board::Entry`): the namespace would be the address tree
itself, with no registry. Its settled parts (shape, not code; identical shapes; checked once, at
meeting; the singleton stays local) are the starting point.

## To design

- **What `global` is:** a modifier on a declaration, "claim a slot at the application's root".
  "Global" means global to the application, on this node.
- **What may be global.** A term, certainly. A constant, a pure function? A cell
  (`global i = *Integer(0)`): someone will want it. Mechanically it is a cell of the root's actor,
  reached by message. The objection is authority: write access to a cell is given by passing its
  `*` (`notes/asterisk-references-2026-03-30.md`), and a global cell gives it to every actor
  unasked. Options raised: (1) allow it; (2) anyone reads, a write needs the `*` passed;
  (3) only immutable things are global (terms, constants, pure functions). An actor type
  (`global Counter = *(…)`), for a remote interface a peer names?
- **The default's word.** A term with no modifier is scoped to its origin. Is that ever written
  (`scoped`, `local`), or is it only the absence of `global`? `local`/`global` match the address
  forms (a local tag is translated at each hop, a global one is anchored).
- **The wire.** A global term's tag, root-relative; how a hop translates it; how a receiver reads
  it against its own root. An identical peer's file-scoped term: by its app-relative path, or by a
  per-link agreement made at meeting.
- **Forwarding:** a value passed A to B to C, where A and C never met: B re-tags it as its own, or
  C refuses it.
- **Collisions at the root:** two files hoisting one name; a hoisted name against the host's
  (`HTML`, `File`); against a file path.
- **A hoisted term's companion:** do its views and helpers come to the root, or stay reachable
  through the declaring file? (`include`, in the peers note.)
- **Reserving `global`** (and the default's word, if written) under the keyword rules: neither is
  a name in the board's code today.

Output: a dated note superseding the namespace section of the peers note where it changes it, and
the tickets to build it.
