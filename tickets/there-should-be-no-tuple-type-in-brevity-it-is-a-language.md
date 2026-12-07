---
created: 2026-12-07
---
# There should be no Tuple type in Brevity. It is a language form, not a type.

## Decision (2026-12-07, the user)

- **A tuple's type is its shape,** `(Integer, k: Integer)`, written or inferred, never a name:
  no `Tuple` type. A tuple whose shape isn't known isn't held by a name: it's built
  (`(1, k: 2)`), spread (`...x`), destructured, taken by a rest param (`(...args)`) or forwarded
  (`-> f()`). A cell holds a declared type or a Map.
- **No computed key on a tuple:** `Tuple.has`, `Tuple.put`, `Tuple.get` go, with nothing added in
  their place. Code that needs one uses a declared type or another form.
- Follows `notes/tuple-2026-12-06.md` (the name) and `a-tuple-s-wire-tag-is-its-shape` (no tag
  names a tuple on the wire).
