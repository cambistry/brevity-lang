---
created: 2026-12-05
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-null-field-goes-on-the-wire-as-null
---
# A null field goes on the wire as null

From review of `redesign-optional-params` (`a1aa8ab6`). Its decision said "the wire is
unchanged"; the commit stopped sending null fields: a named field holding null is left out, and
positionals end at the last that isn't null (erlang and rust also dropped a null's later
positionals, which was a real bug).

```js
// User(id: "u1", nickname: null)
re: [[{ id: 'u1' }]]           // today
re: [[{ id: 'u1', nickname: null }]]   // wanted
```

## Leaning (the user, 2026-12-05)

This looks incorrect. `notes/object-model-2026-12-02.md`: "Absent is not null. A field is
present, possibly holding `null`, or absent." Dropping a null on the wire erases that difference
for the receiver (`? key` destructures, `Object.has`, a receiver without the type's defaults, a
service in another language). Default: a field holding null is sent as null, named or positional;
only a field that is absent is left out. Leaving nulls off would need an explicit exception to
the note, argued for and decided; don't take it by default.

## Work

- Find where each target drops a null field (js `wire.js`, erlang, rust) and which values it
  reaches: typed values only, or open Objects and arg lists too.
- Send null as null; keep the fix to positionals after a null (they are sent, in place).
- Default-on-decode stays: a sender that omitted a defaulted field still reads as its type.
- Tests on js, erlang and rust: a typed value with a null named field and a null positional
  before a non-null one, out and back; an open Object holding a null field, `Object.has` true at
  the receiver.
- Update `notes/optional-params-2026-12-04.md` where it describes the dropping.

## Rejected 2026-12-06

Typed values are right (nulls sent in place, `bv_as` fixed, defaults on decode, the note). Missing
is the case this ticket was filed for: an open Object holding a null field. The Work asked for a
test, on js, erlang and rust: an `Object` with a null named field (and a null positional before a
value) sent to another actor, where `Object.has(o, "k")` is true and the field reads null, and
one with the field absent, where `Object.has` is false. Add it; if an open Object drops its nulls
on any target, fix that too, and say in the commit whether it did.

## Blocked

Waits on `an-object-reply-s-named-values-read-as-positionals-on-erlang-and-rust` (Queued, next).
Done on `t/a-null-field-goes-on-the-wire-as-null` (WIP commit): the rejection's tests, in
`__tests__/core_types/object_has.test.js` ("an Object holding null, sent and received"): an Object
reply goes out with its nulls in place on every target; coming in, a field holding null is there
on js, and on erlang and rust every named field is lost, null or not (the blocking bug). Also
fixed: a shorthand named arg (`:o`) read the bare name on js. An Object nested in an arg goes out
in js's in-memory form: filed, `an-object-in-an-arg-goes-out-as-its-in-memory-form-on-js`.
Next, once that lands: rebase, the full suite, ready again; the commit to say no target dropped
an open Object's nulls (the named part was lost whole on erlang and rust).
