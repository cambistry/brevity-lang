---
created: 2026-12-09
---
# Opre: scalars should travel untagged

Design: `notes/opre-untagged-scalars-2026-12-09.md` (on `main`, uncommitted when this was filed).
Related: `lower-scalar-type-to-json-opre-on-the-wire`, `opre-a-one-slot-tuple-should-travel-as-its-value`.

Today: every arg and reply slot carries a `ty` tag, scalars included; an op with args and no `ty`
is malformed (`untyped-messages-are-suspect-2026-11-27.md`).

    op: [[123, "x"], "$set"]   ty: [["Integer", "Text"]]

Expect: a slot whose type is a JSON scalar (Text, a number, Boolean, null) carries no tag; the
receiver reads the type from the value. A message of scalars only carries no `ty`.

    op: [[123, "x"], "$set"]

- The sender skips by the slot's type, not the value's look: an address keeps its tag. A raw `#<`
  in an untagged string is malformed.
- An address, a typed value, a List, a Tuple (its shape, scalar entries skipped) and a function
  keep their tags.
- A number's lexeme is its kind (decided): `4` Integer, `4.0` Decimal, `4e0` Float. Every target
  writes and reads it so; a target whose JSON library can't gets a codec. A relay keeps the lexeme.
- A receiver may restore full tags at the wire, so dispatch and type matching are unchanged.

Open (in the note; settle before building): the mark for a skipped positional slot inside a `ty`
that stays; what replaces the malformed check; a canonical Float form; a List tagged per element.
