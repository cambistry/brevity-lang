---
created: 2026-12-01
---
# Review: a missing key reads `null`

From `design-bracket-access`. `notes/bracket-access-2026-11-30.md` has a missing key read `null`
everywhere `[]` is: a type's `[key]` returns `T | null` (the note's `T?`), an actor's entry, a
List index out of range, a Dir entry that isn't there. So `c[k] ?? d` gives a default.

To review: the premise itself. `null` for a missing key conflates "absent" with "present and
null", is easy to miss where a value is expected, and leans on `T?` (not built:
`investigate-nullable-type-suffix`).

Alternatives to weigh against it:
- a missing key is an error (a failed read), with a separate presence check (`c[k]?`, `has`);
- `[]` replies an option-like value the caller must unwrap;
- a type's or actor's `[]` decides, with `null` only as its default.

`design-bracket-access` builds with `null` meanwhile, as the note decides.

## Discussion (2026-12-01)

The user, on this:

- A custom `[]` decides for itself: a get typed `Type | null` gives `null` for a missing key,
  one typed `Type` can only give a `Type`, and `set [key]` takes the type it declares. The
  question is only the built-ins: List, Object, Map and the like.
- Their leaning: `null` for a missing key is the built-ins' default, and a generic structure
  *can* hold `null` (`o["newkey"] <- null` failing at runtime seems wrong). The cost is that
  `o[k]` can't tell missing from present-and-null. Usually the two mean the same, but not
  always, so an accessor that tells them apart is wanted.
- Candidates for it: `o["key"]!` (throws if missing; but `!` already means "writes", and this
  might dilute it) and `o["key"]?` (a strong candidate, though it reads a little backwards).

Bearing on `?`: `(expr)?` already exists, the presence check (src/parser.js, `PresenceCheck`):
a Boolean, true when the value is neither `null` nor absent. Its parens are required, so the
form doesn't collide with `?`-ending names. As written it conflates missing with null, exactly
what this accessor must not do. So a bare `o["key"]?` would sit next to `(o["key"])?` with a
different meaning: either the presence check takes over the job for a subscript (a missing key
is false, a present `null` true), or the new form needs another spelling.

The presence check doesn't conflict, since it requires the parens. But this still might be the
higher/best usage. I am fine with not supporting Ruby ? means Boolean/truthy. Brevity is typed,
so we don't need that kind of signal as urgently.

Double bang also worth considering, though I think we may have filled that lane. And also
possible to simply force use of a named function instead of brackets. To a large degree, this
problem is solved on the front end by typing your generics `List[Type]` etc., since then a
slot cannot contain null and null is free for this usage. In that context, how much support
do we want to offer someone who declares a generic with a nullable type, `Object[Type | null]`
and then has a bit of trouble distinguishing null entries from missing entries? I might be
their problem. :) 

## Decision (2026-12-01, the user)

A missing key reads `null`, the built-ins' default; no new syntax. Typed generics
(`List[Text]`, `Object[Integer]`) hold no `null`, so there `null` means missing and `c[k] ?? d`
is exact. A custom `[]` decides by its type (`T` can't give `null`, `T?` can). For the rare
`Object[T | null]` that must tell a stored `null` from an absent key, a named function:
`object-has-tells-a-missing-key-from-a-null-one`. A List needs none (`i < List.size(xs)`).
`(expr)?` keeps its meaning, `!` keeps "writes", and no `!!`.

