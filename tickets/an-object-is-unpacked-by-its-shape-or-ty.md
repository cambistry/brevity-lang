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

## Blocked

Waits on a scope decision (asked 2026-12-02).

**Done, on `t/an-object-is-unpacked-by-its-shape-or-ty` (WIP commit, green on js; erlang and rust
green on the Object tests):** a received op's args are split by the message's `ty` on every target
(JS `BvObject.byTy`, Erlang `bv_object_args`, Rust `BvObject::args`, which also splits by the
function's shape when there's no `ty`: no named param, every value positional). A spread's reply
packs its value first, and only a rest param is tagged with the arg list's `ty`. Both tests in
`core_types/object_names.test.js` ("an Object, a positional value") pass on all three, including
the Rust own-call case.

**Not done: the guesses in `pack` are still there.** Removing them (tried on JS: 113 tests fail)
breaks the in-process round trips that pack a value and read it back: an own call's or an
instance's reply read with `BvObject.one(BvObject.pack(…))`, views, peers, lambdas. About 45 such
sites in JS, as many in Erlang and Rust. Each needs the shape the compiler knows passed in.

**The question:** land what's done now and move "the guesses go" into
`known-object-shapes-compile-to-slots`, which removes those round trips altogether (a known shape
held in slots, no container) — or finish it here, threading the shape through every site first.
Leaning: land and move it, since the slots ticket rewrites the same sites.

Next, on either answer: run the full suite on the branch; if landing, add the moved item to the
slots ticket and land this one with the full suite.
