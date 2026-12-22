# Peers and the types they share — 2026-12-07

Decided with the user, 2026-12-07, except where marked leaning or open. How peers sync state
through Plover alone, and what a type is when its values cross nodes. Its first use is the board
(`board-sync-2026-12-07.md`). Supersedes, for a type whose values cross nodes, "the authority is
the defining path" in `type-authority-address-tags-2026-10-26.md`; within one host that note
stands. Not implemented.

## Peers

- **The hub is a peer,** one that specializes in propagating state: always on, persistent, known
  to every station. No address tree has it at the root.
- **Peers subscribe to each other.** A station and the hub each subscribe to the other's state.
- **Every peer publishes its merged state:** what it wrote and what it heard. So a peer passes on
  what it heard.
- **The state is a join** over keys. Merging a state already merged changes nothing, and neither
  does merging an older one.
- **The circularity guard is the join, and a write made only on change.** A peer writes its state
  cell only when a merge changes it, and only a write publishes. An echo changes nothing, so it
  stops there. No origin filters, hop counts or cycle detection.
- **A partition needs no protocol of its own.** While a link is down its subscriptions go quiet.
  When it's back, the peers subscribe again, and the first reply is the other's whole state, which
  the join takes. A `re` lost with the link is superseded by that reply.

## The hub settles conflicts

For a key changed on both sides before either heard the other:

- **The hub sequences.** It numbers each key's versions. A client's edit names the version it was
  based on, and the hub takes it only if that is still current; otherwise the hub's value stands
  and the client adopts it. The first edit to reach the hub wins.
- **A client holds its edits as pending** until the hub's entries show the key's version past
  their base, accepted or lost. Its view is the hub's entries with its pending edits laid over
  them.

## This phase

No library yet. Sync is made to work in pure Brevity and core types, with tuples for compound
data on the wire. The point is to find the mechanical gaps, then fill them so the language says
it reliably and readably. Wrapping it in a package (a `Peer[T]`) comes after.

A tuple is never tagged (its `ty` documents its content), so it crosses nodes as pure shape. The
type-identity question (Types across nodes, below) waits for declared types.

## The model, run

Run under plover (js) on 2026-12-07, as one app with a `Peer` class, highest stamp wins (before
the hub sequenced). Answering its own `sub @heard`, a peer's reads of the peers it has met are
subscriptions (`reactive-reads-2026-12-04.md`), so meeting a peer subscribes to it:

```brevity
type Entry(key: Text, value: Text, time: Integer)

Peer = (@name: Text) -> *{
  @state *List[Entry] = []
  peers *List[Peer] = []
  @get = { @state }
  @meet! = (other Peer) -> { peers <- List.append(peers, other) }
  @heard = { List.map(peers) (p Peer) -> { p.get() } }
  @put! = (key Text, value Text, time Integer) -> { take!([Entry(key: key, value: value, time: time)]) }

  newer = (e Entry, s List[Entry]) : Boolean -> {
    same = List.filter(s) (d Entry) -> { d.key == e.key and d.time >= e.time }
    List.size(same) == 0
  }
  take! = (s List[Entry]) -> {
    now List[Entry] = @state
    fresh = List.filter(s) (e Entry) -> { newer(e, now) }
    if List.size(fresh) > 0 {
      keys = List.map(fresh) (e Entry) -> { e.key }
      kept = List.filter(now) (d Entry) -> { not List.contains(keys, d.key) }
      @state <- List.concat(kept, fresh)
    }
  }
  sub @heard, (all List[List[Entry]]) -> { over(all) (s List[Entry]) -> { take!(s) } }
}

hub = Peer(name: "hub")
board = Peer(name: "board")
@link! = {
  board.meet!(hub)
  hub.meet!(board)
}
```

Two peers worked: a write at either reaches the other, an older write of a key is dropped where
it's made, each write is taken once by each peer, the echo is heard and not taken, and then
nothing moves.

Three peers with cuttable links didn't run correctly, through bugs in reactive reads across
instances (`fix-reactive-reads-through-instances-lose-subscriptions`). Healing every link still
converged every peer once. The model also met
`fix-an-instance-s-cell-read-through-a-reference-gives-null` (so it reads `p.get()`, not
`p.state`) and `fix-a-call-s-list-of-records-in-a-tuple-field-replies-null`.

## Gaps

For the model's tests to confirm.

**Plover:**

- **An address leaving a host is a file path** (`from: /Users/…/door.bv`, in
  `__tests__/plover/outside`): local, unroutable, and it leaks the filesystem. It needs to be
  app-relative, under the station's handle.
- **From outside, only the root can be reached.** A peer's subscription to another's state needs
  inbound routing to any actor, and a rule for what a node exports
  (`actor-entries-are-public-only-2026-12-01.md`).
- **One node per host.** `start` shares one actor per file among its apps; a simulator needs hosts
  side by side in one process.
- **File and Dir use the real disk.** Each simulated host needs a filesystem of its own.
- **A subscription that ends:** a subscriber can't tell a quiet publisher from a gone one
  (`writes-are-one-way-2026-12-07.md` lists the dead remote too).
- **The re-sent `$sub` after a link heals:** the same id, which keeps a reactive read's kept
  dependency matched, or a new one.

**Language:**

- **Peers are values.** A peer learns of others at run time, so its subscriptions are to addresses
  held in values, not `use` paths. A remote interface needs a type that a param, a cell and a
  `List` can name (`interface-type-refs-2026-04-16.md`), and an address handed to another host
  must be translated on the way out.
- **Subscriptions made and ended at run time,** one per peer, held in a collection: their lifetime
  is the open question of `escaping-frames-2026-11-23.md`.
- **Keyed state.** There's no map type; a list of entries stands in, at a cost to every merge.
- **No fold.** Merges are loops or filter chains; `List.fold` or a group-by would shorten them.
- **Text order** for a tie-break: no test or doc shows `<` on Text.
- **The clock.** `Station.now` is ISO Text; a stamp wants an Integer.
- **Open turns.** An edit that reads the state and then writes interleaves with a merge arriving
  meanwhile (`open-turns-in-practice-2026-12-05.md`).
- **Every evaluation publishes.** Publishing only a changed value is the later decision noted in
  `reactive-reads-2026-12-04.md`.

## Types across nodes

Not this phase: tuples travel untagged, so none of this arises until declared types cross nodes.
Raised by a library `Peer[T]`, a generic type written in Brevity that syncs a `T` among peers.

### The wrinkle

A type's wire identity is its authority, where it's defined (10-26). A local tag (`::Entry`) is
translated as it leaves, like any address. Two peers running the same code each define `Entry` at
the same path in their own trees. A's reaches B as `<A's node>:/sync/slice ::Entry`, so to B it is
foreign, and a typed bind refuses it.

### Decision

- **A type's singleton is local.** Its functions, views and helpers add execution to a value
  store. They can't be shared easily or reliably with execution elsewhere, and needn't be.
- **What peers share is a shape.** A shape is already expressed in service doc notation. Two peers
  need only agree that the data they share has the same shape, or a compatible one, not that they
  run the same helper library.
- **An app asserts an application "global" namespace.** It's "global" only by the convention of
  the app and the peers it admits, and it must not collide with the host's real globals (`File`,
  `Dir`, `HTML`).
- **The namespace is registered with the plover host.** The type's singleton stays local and is
  addressed locally through that name: the host resolves the conventional name to this node's
  singleton. A value tagged with it on the wire means the same name on every node, and each node
  reads it through its own singleton.

So a tag leaving a node names the shared namespace (`Board::Entry`, say), not a path in the
sender's tree. A receiver checks the value against its own `Board::Entry`'s shape, never against
the sender's code.

### Why

- A path naming the sender's tree makes the same data foreign to every other peer.
- Agreeing on code (a library, a version, a hash) asks more than sync needs, and breaks when peers
  update at different times. Agreeing on shape is all it needs.
- The singleton's capabilities are execution, and execution stays where it runs.

### Settled (the user, 2026-12-07)

- **Compatible means identical, for now:** the same fields, of the same types. A peer whose
  version of the shape differs is refused. A looser rule can come later.
- **Declared in source:** a declaration in the app's Brevity names the namespace and the file
  whose types it exports. The host reads it at build and registers it.
- **Checked once, at meeting:** peers exchange their namespace's shapes (in the service doc) when
  they meet. A peer whose shapes aren't identical is refused then, and its values aren't checked
  again one at a time.

### A local copy of a type's singleton

Raised by the user (2026-12-07); leanings below. A consequence of the decision: since a type is
its shape, the singleton that serves it can be swapped. An actor, or a scope in one, can override
a bundled type's singleton and run its helpers locally, so it doesn't pay a message for each
helper call. The typical form is a Brevity `include` (or `import`), which duplicates a remote
declaration locally, possibly selectively.

Prior art: `actorization-bundling-2026-05-15.md`, "bundle location follows actor location", and
its hypothetical selective form `*List(...) with { sort, filter }`.

- **It's safe because a namespace holds no state.** A type's namespace is functions only, and
  pure: no cells, and no `!` or `.` functions (`type-namespaces-2026-11-25.md`). A copy behaves
  as the original does, and only where it runs changes. Purity isn't checked yet. A copied
  function that reads another actor still messages it, so the copy stays correct, just less local.
- **The copy keeps the shared name.** Values made by the local copy and by the remote singleton
  are one type (same name, same shape), so they mix freely.
- **The copy's own references resolve as from its source.** A `use` path in the included file is
  relative to that file, not to the file that includes it.
- **Selective:** the named functions and those they call, pulled in transitively, at function
  granularity as in the bundling note.
- **The source must be at hand at build:** the defining file in the app, or a library on disk.
  A peer's code is never needed. A node includes from its own copy of the library, and peers
  agree on the shape alone.
- **`include` over `import`** (leaning): the word says the code is duplicated here, whereas
  `import` suggests binding names to something that stays elsewhere. Neither is reserved today.

## Open

- **Whole state on every change,** fine at a board's size. Deltas can come later without changing
  the guard.
- **Removal** is an entry with a later version (a released claim, marked released). Whether
  tombstones are ever collected is open.
- **Meeting:** a peer knows the hub's address from config, subscribes to it, and asks it to
  subscribe back, since the hub can't discover it.
- **The declaration's spelling,** and `include`'s (selective: `include S::Slice { earlier }`?).
- **A hand-written override:** a scope that writes its own namespace functions for a type, the
  shape unchanged. `include` would be the copying case of it.
- **What a refused peer hears,** and what its operator sees: the two shapes, side by side.
- **Reserved names:** what the host refuses to register (its own services, other apps' namespaces
  on one host).
- **Generics:** `Peer[T]` needs a type param on a class written in Brevity, and a constraint on
  `T`: a value (no addresses), in the shared namespace, with a key.
