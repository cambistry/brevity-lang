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

## A tuple as a chain (the user, 2026-12-23, later the same day)

Narrows, in `list-spread-and-gather-2026-12-23.md`, "More than one tuple takes `...`, in a List
literal and in args alike": in args it no longer holds (below); in a List literal it stands.

### Decided

- **A slot with no type written holds a chain:** the head of a tuple, each cell a value (or a
  chain), an optional label and a `next`. A one-cell chain with no label is its value: `(1)` is
  `1`. The collapse rule (`plover-one-slot-tuple-2026-12-09.md`) is that normalization.
- **A slot can hold a tuple without spreading it, positional or named:** `f(x: (head: 1, tail: 2))`,
  `f(x: (1, 2))`, `((1, 2), (3, 4))`. `f(x: (1))` is `f(x: 1)`: the parens compose nothing.
- **`f(t1, t2)` passes two args, each a tuple.** `f(...t1, ...t2)` splices them into one run.
  Nesting holds a tuple in a slot; `...` splices one in.
- **A lone tuple spreads by standing (`f(t)`) by the collapse rule:** a one-slot tuple holding `t`
  is `t`.
- **The bind rules stand.** The chain is what a slot holds, not how a name comes to hold it:
  `...x = (1, 2)` holds a tuple, `x = (1, 2)` is an error, `a = two()` drops `two`'s `k`.
- **No List of tuples.** A List's type argument is a type, and a tuple is none: `[t1, t2]` stays
  refused.

### Thoughts (not decided)

- **Memory.** `((1, 2), (3, 4))` is two cells, each holding a chain of two;
  `(...(1, 2), ...(3, 4))` is one chain of four.

  ```
  ((1, 2), (3, 4))   [·]──next──▶[·]
                      │           │
                     [1]─▶[2]    [3]─▶[4]

  (1, 2, 3, 4)       [1]─▶[2]─▶[3]─▶[4]
  ```

- **The chain is the meaning, not the layout.** Slot counts are known at compile time (except a
  List's run), so the front end lowers a chain to nested fixed shapes: `{{1, 2}, {3, 4}}` in
  Erlang, nested tuples or structs in Rust, `[[1, 2], [3, 4]]` in Plover with
  `ty: [['Integer', 'Integer'], ['Integer', 'Integer']]`. The `ty` tells an inner tuple from a
  List value. A linked walk is needed only where length is known when it runs: a List's run, and
  the actor and overload chain (`an-actor-is-an-addressed-tuple-2026-12-21.md`, resolved from
  the head, `yield` down it).
- **Destructuring a nested tuple** is open. `a, b = ((1, 2), (3, 4))` binds `a` a tuple without
  `...`, which the bind rule refuses; `...a, ...b = …` reads as two rests. Options:
  1. A nested pattern: `(a, b), (c, d) = …`; `(...p), q = …` holds one slot's tuple whole.
  2. `...` marks any slot held as a tuple, not only the rest (`...more`'s reading as the rest
     breaks).
  3. Named fields only by a pattern: `x: (...p) = …`.

  Leaning 1: patterns mirror the structure, and `...` keeps its one meaning.
