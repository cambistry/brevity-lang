# `Tuple` is no type (2026-12-23)

The user, 2026-12-23. Supersedes `a-tuple-of-types-is-a-type-2026-12-22.md` whole. Supersedes, in
`tuple-is-the-supertype-of-terms-2026-12-19.md`: "`Tuple(…)` builds a tuple a name holds. If a tuple
is bound, it has a type: `Tuple`", "`Tuple` is the supertype of every term", its "Follows" section,
and the forms `f(...t)` and `x, :k = ...t`. Stands, in
`a-tuple-shape-types-only-a-function-2026-12-16.md`: "a shape is not a type a name can hold".

## Decision

- **A tuple of types is not a type in and of itself.** `(a: Integer, b: Text)` is never a name's or
  a param's type.
- **`Tuple` is retired:** no type, no constructor, no word that composes or forces a tuple. It is
  never a `ty` on the wire.
- **A tuple is forced by the spread operator in a destructure:**

  ```brevity
  ...t = two()
  a, :k, ...more = two()
  ```

- **A name so bound is a tuple, nothing special.** A tuple spreads into args by standing there:
  `f(t)` passes `t`'s slots as `f`'s args.
- **Spread is valid only in structuring:** `...a, ...b`, `(x, y, ...z)`, `return ...t, z: 3`, a
  destructure's rest. `f(...t)` is not valid syntax, nor is a lone `...t` that structures nothing.
- **A tuple's slots are each typed** (every-name-is-typed-2026-12-08.md): its `ty` is its slots'
  (`ty: { a: 'Integer', b: 'Text' }`), which describes it without being a type. In an `Anything`
  slot it goes out tagged so, slot by slot.
- **A term has no supertype.** It is destructured only by spread
  (a-type-value-destructures-only-by-spread-2026-12-05.md).

## Reasons

- `Tuple` says nothing on the wire of what a slot holds; the slots' types do.
- A tuple is a control/flow structure (2026-12-19), not a value kind: forcing one is a destructure's
  work, not a constructor's.

## Open

- `Term` and/or `Type` as supertypes, later.
