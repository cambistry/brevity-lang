---
created: 2026-12-07
---
# A tuple is a form, not a type

Build `notes/tuple-is-a-form-2026-12-07.md`. Follows `rename-brevity-object-to-tuple` (on
`origin/main`) and `parens-build-a-tuple-in-an-argument-and-an-annotated-bind`.

- No type named `Tuple`: `o Tuple`, `*Tuple`, `...args Tuple`, `as Tuple` fail as an unknown
  type does. No `Tuple(…)` constructor: parens build a tuple.
- `(...)` in type position is the open shape: `o (...)`, `obj *(...) = (key: "val")`,
  `(Text, ...)`. Today it fails ("Expected type in object type, got ELLIPSIS"). It holds the open
  representation (`notes/object-model-2026-12-02.md`); a known shape widens to it, and narrows
  from it as a destructure does.
- `Tuple.put`/`get`/`has`/`keys`/`entries`/`from` stay, as a namespace (as `Math` is), over any
  tuple. A computed key gives `(...)`.
- Every target and opre; tests (`__tests__/core_types/structure.test.js` and the rest naming the
  type), errors, `LANGUAGE_OVERVIEW.md`, `LANGUAGE_FEATURES.md`.

Note's open point for the user: `(...)` as the open spelling, and the namespace staying until Map
(`map-type-package`), are Claude's default (2026-12-07), to confirm before building.
