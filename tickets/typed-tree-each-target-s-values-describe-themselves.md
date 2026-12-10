---
created: 2026-12-09
---
# Typed tree: do each target's values describe themselves?

Phase 3 of `notes/typed-tree-2026-12-09.md` (decisions 7 and 8), its open point: a value's wire
`ty` comes from what it holds, so every target must tell apart, at run time, an Integer, a
Decimal, a Float, a Text, an actor, a term, a tuple and a List (its elements' types: `[]` is
`["%t", "List", []]`).

Want: a table per target (js, erlang, rust, browser) of each type's in-memory representation,
whether it's told apart from every other, and where it isn't, what would make it so. Known: rust
holds many values as JSON (`Value`), where Text and an address are both strings (an address told
by its `#<`) and number kinds may collapse. Also: each target's sites that pack, unpack or convert
a value for the wire (rust's `toJsonValue`, `convertFromValue`; js's `BvObject.pack`; erlang's
`bv_object_pack`, `bv_wire_*`), as the inventory for the one crossing.

The findings go in the note; phase 3's per-target tickets are filed from them. An investigation:
no code changes.
