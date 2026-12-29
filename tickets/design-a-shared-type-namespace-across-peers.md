---
created: 2026-12-07
---
# Design: a type shared among peers by a conventional namespace, registered with the opre host

**A later phase** (the user, 2026-12-07). The current phase syncs with pure Brevity, core types
and tuples, which travel untagged, so the problem below doesn't arise yet. This ticket is for
when declared types cross nodes, as a library would need.

Note: `notes/peers-and-types-2026-12-07.md`, "Types across nodes". Raised by a library `Peer[T]` (written in
Brevity, not built in) that syncs a `T` among peers through Opre alone.

Today: a type's wire identity is its authority, the path where it's defined
(`notes/type-authority-address-tags-2026-10-26.md`). A local tag is prefixed with each parent's
address as it leaves. So two peers running the same code each see the other's type as foreign,
and a typed bind refuses it.

Expect: as decided (the user, 2026-12-07):
- A type's singleton (its functions, its views) is local. Peers share the shape, which service doc
  notation already expresses, not code.
- An app asserts an application "global" namespace, a convention among it and its admitted peers,
  clear of the host's real globals. It is declared in source and registered with the opre host,
  which resolves the name to the local singleton.
- A type tag leaving a node names the shared namespace, not a path in the sender's tree.
- Compatible means identical shapes, for now. Peers exchange their namespace's shapes when they
  meet, and a mismatch is refused then, not value by value.

Decide:
- The declaration's spelling.
- What a refused peer hears, and what its operator sees.
- The names the host refuses to register.
- What `Peer[T]` needs of generics: a type param on a class written in Brevity, and a constraint
  on `T` (a value, in the shared namespace, with a key).
