---
created: 2026-12-08
commit: https://github.com/cambistry/brevity-lang/compare/main...t/infer-type-types-actor-function-and-anything-values
---
# `inferType` types actor, function and `Anything` values

From review of `inference-types-actor-and-anything-replies` (accepted 2026-12-08 with this
follow-up).

That ticket refuses an untyped bind by asking `valueTypeOf` (`src/validate.js`) for its value's
type where `inferType` finds none: a construction of a class here is an instance of it, a
sub-service or a write's reply on an actor an `Actor`, a function its signature, live text `&Text`,
an element of an `Anything` `Anything`, a tuple its shape, an `if` its branches' types merged, a
call what its function replies. `Anything` here is the written type only: a param is written
(`a-function-s-params-are-written`), so an untyped one stands for nothing. It types binds, but only for the refusal: `inferType`, which every
target's codegen reads, still gives nothing for those values.

Want: `inferType` types them itself, e.g. by marking the nodes in a pass, as `resultTypeEnc` already
marks a dependency's constructions (`markConstructions`, `src/public_classes.js`). Then
`valueTypeOf` goes, and the refusal reads `inferType` alone. The codegen of every target sees
the new types, so check each one against the full suite. Where one reads a type it didn't get
before, that's a gap to fix, never a reason to drop the type.

Builds on `valueTypeOf`, so it starts once `inference-types-actor-and-anything-replies` has landed.
Blocks `no-type-is-a-compile-error-everywhere`: with codegen's fallbacks gone, a bind of an actor
or a function that `inferType` doesn't type is an error.

Likely the cause of `erlang-and-rust-a-call-on-an-instance-a-function-replies-goes-to-null`:
codegen doesn't know `c = mk()` holds an instance, so erlang and rust post `c.get()` to `null`.
That ticket's cases are tests here, on every target. It stays its own ticket, next, until its
tests show this settled it.

Tests: that ticket's cases, and a bind of each kind above read by codegen (a call on it, a reply
of it with its `ty`) on js, erlang and rust.

## Done (2026-12-08)

- `refuseUntypedBinds` marks each untyped bind's value with what `valueTypeOf` finds
  (`valueTypeEnc`), and `inferType` returns the mark first; the refusal is a second pass that
  reads `inferType` alone. `valueTypeOf` stays as the marking pass's inference: the mark is
  how `inferType` gets those types. A bind of `Anything` becomes `r Anything = …`, so every
  target tags its value with its own type (js and erlang omitted the `ty` of a call's
  `Anything` before; rust now tags it too). `Actor` and `&Text` aren't data types. A
  construction through a compiler-made forwarder (`classbase__N`) is `Actor`, not that name.
- Codegen gaps found and fixed: erlang and rust track `c = mk()` / `c = if …` of an instance
  of a spawned or pooled class as its pid or instance ref, so `c.get()` reaches it (the cases
  of `erlang-and-rust-a-call-on-an-instance-a-function-replies-goes-to-null`, which this
  settles); rust reads a held actor's reply into a typed bind (`heldActorValue` takes an
  instance type), holds a typed name bound to `Anything` as a Value, clones a bare local
  passed as an arg, and names a hoisted function-typed call's value for its field.
- Tests: `__tests__/types/value_types.test.js` (each kind, js/erlang/rust/browser); `ty` added
  where a value of anything now goes out tagged (`structure`, `reply_untyped_names`).
