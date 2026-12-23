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
  (a-type-value-destructures-only-by-spread-2026-12-05.md): a term needs `...` to be taken as a raw
  tuple, `x, y = ...t`. The lone spread refused is a tuple's: `x, :k = ...t` is `x, :k = t`.
- **A bind takes one value.** `a = (1, k: "a")` would bind `a` its one value, `1`, but is a compile
  error: the `k` value is made and abandoned. So `p = (a: 1, b: "x")`, `s = 1, 2` and `c = (...a)`
  are refused too; a tuple is held only by `...p = …`. An overload, a tuple of functions
  (overloads-are-tuples-2026-12-15.md), is bound as it is: `h = (&f, &g)`.
- **`...t = v` forces a tuple of any value:** a call's reply, a tuple written out, a term's fields,
  one value. A tuple of one slot is that slot's value (the collapse rule): `...one = 5` binds `5`.
- **A tuple standing as a positional arg spreads into the call's args:** `f(t)`, `t` holding
  `(1, k: "a")`, is `f(t[0], k: t.k)`, each slot read typed as it is; `f((1, k: "a"))` alike. A
  named arg's value is one slot, and a tuple there is held whole: `f(x: (head: 1, tail: 2))`.
- **A rest param `(...xs)` is a tuple of its caller's args:** its slots typed per call as its
  caller's args are, never `Tuple`; read or forwarded whole, each slot tagged as it came; named
  args kept.
- **A List conversion is explicit:** a rest param, a tuple, is never taken as a List implicitly.
- **Nothing makes a tuple "typed": its slots are.** `more` in `a, ...more = two()` holds the slots
  left, each typed; a merge (`...a, z: 3`) is a tuple of the merged slots, each typed. Its `ty` is
  its slots'.

## Reasons

- `Tuple` says nothing on the wire of what a slot holds; the slots' types do.
- A tuple is a control/flow structure (2026-12-19), not a value kind: forcing one is a destructure's
  work, not a constructor's.

## Open

- `Term` and/or `Type` as supertypes, later.
