---
created: 2026-12-07
---
# Client–hub sync should be modelled as two Brevity actors, the hub settling conflicts

Design: `notes/peers-and-types-2026-12-07.md` (the hub is a peer; peers subscribe to each other;
a write only on change is the circularity guard). Decisions below are the user's, 2026-12-07.

Today: client–hub sync exists only as notes and a scratch run of two mutually subscribed peers.
Nothing tests it, and conflicts are settled by the highest stamp.

Expect: a test suite that models one client and one hub, each able to change the state, as simply
and transparently as possible, with the hub deciding every conflict.

**This phase (the user, 2026-12-07): pure Brevity and core types, no library.** Compound data
travels as tuples. The aim is to find the mechanical gaps, and then fill them so the language
says it reliably and readably, before anything is wrapped up as a package (no `Peer[T]`). Record
each gap met, with its workaround, in the ticket as it's found.

## Decisions

- **The hub sequences.** It numbers each key's versions. A client's edit names the version it was
  based on. The hub takes it only if that version is still current, and the key's version goes up
  by one. Otherwise the hub's value stands. The first edit to reach the hub wins.
- **One script, two instances:** `Client` and `Hub` classes in one test script, run with
  `__tests__/helpers.js` on every target. No opre: the separate-files form needs the hub to
  subscribe to an address handed to it, an open gap (`notes/peers-and-types-2026-12-07.md`, Gaps).
- **A conflict is made by taking the client offline:** a flag on the client gates its link both
  ways. Offline, both sides edit; back online, the test checks who won.
- **Plain key/value state:** entries of key, value and version, each a tuple
  (`(key: Text, value: Text, version: Integer)`), not a declared `type`. A tuple is never tagged
  (its `ty` documents its content), so it is pure shape on the wire.

## A shape to start from

Expect (a starting point, not decided):

- **Hub:** `@entries`, the accepted entries with their versions. It subscribes to the client's
  pending edits and takes each one whose base is the key's current version. `put!` is the hub's
  own edit (the version goes up). It writes `@entries` only when something was taken.
- **Client:** `@entries`, the hub's as last heard, and `@pending`, its edits not yet settled, each
  with its base version. It subscribes to the hub's entries. Hearing them, it adopts them and drops
  each pending edit whose key's version has passed its base, whether accepted or lost. It writes
  `@pending` only when it drops something. Its view is the entries with the pending edits laid
  over them.
- Peers read each other through getters, not `p.cell`
  (`fix-an-instance-s-cell-read-through-a-reference-gives-null`).

## Reference points

Today:

- `__tests__/self/peer.test.js`: two actors gossip by pushing. `@peer *class | null`, wired from
  outside (`a.peer <- b`), is how two instances in one script learn each other's address without
  an interface import. Its loop guard is two ops: `add!` forwards, `gossip!` doesn't.
- `__tests__/self/peer_list.test.js`: peers share a list passed at construction
  (`P: *List[class]`) and subscribe to it (`sub P, …`). That is the subscription form that
  compiles; a function can't subscribe to its own params.
- Both read peers through getters, never `p.cell`. Their style (`objectContaining`, one `run!`)
  predates `memory/testing.md`: don't copy it.
- Open: whether `sub` on a peer held in a cell (`sub @peer.entries`) follows the cell when it's
  rewired.

## Cases

Expect:

1. A client edit reaches the hub, is taken at version 1, and comes back settled: nothing is
   pending.
2. A hub edit reaches the client.
3. Offline, the client edits `x` and the hub edits `x`. Back online, the hub's value stands on
   both sides, and the client's edit is dropped.
4. Offline, each side edits a different key. Back online, both stand on both sides.
5. Offline, the client edits `x` and the hub doesn't. Back online, the client's edit is taken.
6. After each case the system goes quiet: a write count on each side is exact. An echo changes
   nothing and isn't written.

Each case is an `expectBehavior` step with its exact reply (`memory/testing.md`). It's one script,
so fold the cases into it.

## Watch for

`fix-reactive-reads-through-instances-lose-subscriptions`: a link gated by a flag (a dependency
dropped and taken up again) is where it showed. If the offline cases hit it, that ticket blocks
this one.
