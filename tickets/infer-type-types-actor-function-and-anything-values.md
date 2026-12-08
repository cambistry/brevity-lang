---
created: 2026-12-08
---
# `inferType` types actor, function and `Anything` values

From review of `inference-types-actor-and-anything-replies` (accepted 2026-12-08 with this
follow-up).

That ticket refuses an untyped bind by asking `valueTypeOf` (`src/validate.js`) for its value's
type where `inferType` finds none: a construction of a class here is an instance of it, a
sub-service or a write's reply on an actor an `Actor`, a function its signature, live text `&Text`,
an element of an `Anything` `Anything`, a tuple its shape, an `if` its branches' types merged, a
call what its function replies. It types binds, but only for the refusal: `inferType`, which every
target's codegen reads, still gives nothing for those values.

Want: `inferType` types them itself, e.g. by marking the nodes in a pass, as `resultTypeEnc` already
marks a dependency's constructions (`markConstructions`, `src/public_classes.js`). Then
`valueTypeOf` goes, and the refusal reads `inferType` alone. The codegen of every target sees
the new types, so check each one against the full suite. Where one reads a type it didn't get
before, that's a gap to fix, never a reason to drop the type.
