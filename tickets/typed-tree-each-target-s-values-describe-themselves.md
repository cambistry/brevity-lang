---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/typed-tree-each-target-s-values-describe-themselves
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

## Done

`notes/typed-tree-target-values-2026-12-15.md` (on the branch): each target's representation of
each type, what collides, what js replies (run), where each target crosses the wire, and what would
make each describe itself. The answer: no target's values describe themselves; a term is the one
value apart on all three, and it's put in its wire form before the crossing. The decided number
lexeme holds on no target. `typed-tree-2026-12-09.md`'s open point points to it.

Filed from it (top of To Do): `every-target-writes-and-reads-a-number-by-its-lexeme`,
`typed-tree-js-values-describe-themselves` (its table the cases, each run),
`typed-tree-erlang-values-describe-themselves`, `typed-tree-rust-values-describe-themselves`,
`decide-a-blob-s-wire-form`.

### Probed

No code changed: the branch adds a note and one line to another, so nothing compiles differently
and no test runs it. The js claims in the note were run under node against compiled programs (three
re-run by hand: a whole Float, a `(head, tail)` Tuple, a Decimal `1.10`); erlang and rust were read
from their runtimes and generated code, not built (spot-checked: `bv_as_kind` on both,
`json_encode`, `BvDecimal::to_value`). Not run: erlang and rust replies.
