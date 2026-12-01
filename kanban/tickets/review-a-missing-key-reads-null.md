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
