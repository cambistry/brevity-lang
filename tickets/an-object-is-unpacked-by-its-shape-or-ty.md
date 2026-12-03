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

## Found (from a-reply-s-spread-keeps-the-fields-beside-it)

A case to cover: an Object passed as the one arg of the actor's own function, on Rust, arrives
as `null`. The payload `[{m: 2}]` is packed with the object read as named args, so the param
`a` (positional 0) is empty. js and erlang reply `{ m: 2, n: 1 }`; rust replies `{ n: 1 }`.

```brevity
both = (a Object) -> {
  return ...a, n: 1
}
@viaFn = {
  given Object = (m: 2)
  o Object = both(given)
  return o
}
```

## Decision (default, 2026-12-02)

A message with no `ty`, unpacked where the compiler doesn't know the shape, is read by the wire
rule alone: a trailing plain object is the named part. That is the one reading left without a
shape or a `ty`, and only for an untyped message, which `untyped-messages-are-suspect-2026-11-27.md`
already calls a defect. The value-based exclusions (`__type`, an actor ref, a cons cell, a
Decimal, a packed Object) go: with a `ty`, its last entry says whether a named part is there; with
a known shape, the shape does.

## Decision (2026-12-02, the user)

"An op with args and no ty is malformed opre. Needs to be fixed from that end." Every op that
carries args carries `ty`, on every target, including the messages a program sends itself (an
own call's `#selfSend`, a view's, a peer's, a lambda's), and a reply carrying values carries `ty`
for them. A receiver then unpacks by `ty` alone, and `pack`'s guesses go.

Done so far (branch `t/an-object-is-unpacked-by-its-shape-or-ty`): a received op's args are split
by `ty` on every target (JS `BvObject.byTy`, Erlang `bv_object_args`, Rust `BvObject::args`).
Next: tag every in-process send and reply, then remove the guesses from `pack` (the 113 JS tests
that failed when they were removed are the map of the untagged sites).

## Scope (2026-12-02, the user)

"If there are other instances like this, file a ticket. The language itself should actually
reject the message." This ticket lands the receiving side: an op's args split by `ty` on every
target. Tagging every in-process send and reply, refusing an untagged op from anyone, and
removing `pack`'s guesses are `an-op-with-args-and-no-ty-is-refused`.
