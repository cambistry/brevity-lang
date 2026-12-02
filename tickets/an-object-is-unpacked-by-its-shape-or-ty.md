---
created: 2026-12-02
---
# An Object should be unpacked by its shape or its `ty`, never by looking at the value

Second of the Object model's tickets (`notes/object-model-2026-12-02.md`). After
`an-object-s-names-are-sorted-and-unique`.

Today: `pack` on each target guesses an Object's parts from the value. A list's trailing map is
the named part unless it holds `__type` (JS also excludes actor refs, cons cells, Decimals and
packed Objects): `BvObject.pack` in `src/codegen/javascript/preambles.js:742`,
`bv_object_pack` in `src/codegen/erlang/preambles.js:781`, `BvObject::pack` in
`src/codegen/rust/types.js:144`. So an `Object`-typed positional field that comes last is read as
the named part (open in `positional-type-fields-2026-11-26.md`).

Want: an Object is unpacked by the shape the compiler knows, or by the message's `ty` where it
doesn't. No `pack` inspects a value to find the named part.

Done when: the guesses are gone from all three targets, a test sends a plain Object as a last
positional field and gets it back as one, and the full suite is green.
