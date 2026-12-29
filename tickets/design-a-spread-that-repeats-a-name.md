---
created: 2026-12-05
---
# Design: a spread that repeats a name

Open question in `notes/object-model-2026-12-02.md`: "A spread that repeats a name (`(...a, ...b)`
with a name in both). Error, or the later one wins as an update (which `<|` may already cover)."

`a-reply-s-spread-keeps-the-fields-beside-it` (`b64f8c88`) built the default
`an-object-s-names-are-sorted-and-unique` took.

Today: a name two parts give is an error, at runtime when a spread brings it (a name written twice
in the source is a compile error already).

```brevity
a Object = (x: 1, z: 9)
return ...a, z: 3       \ today: ex: { clash: 'error' }
```

Expect: not decided.

Decide, from a design perspective:

- **Error** (as built): a clash is never silent; an update is spelled as one (`<|`).
- **The later wins**, as in JavaScript: `(...defaults, ...given)` and `(...a, z: 3)` read as
  overrides. Overlaps `<|`; what would each be for?
- Does the answer differ for a field written beside a spread (`...a, z: 3`, an explicit override)
  and two spreads (`...a, ...b`, likely an accident)?
- With a known shape on both sides the clash is known at compile time: a compile error there, or
  the same rule?
- Consistency with `notes/spread-reads-a-type-s-fields-2026-12-05.md` and spreads into
  constructions and args.

Done when the rule is decided in a note, and a follow-up filed if it changes what was built.
