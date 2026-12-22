# Tuple is the supertype of terms (2026-12-19)

The user, 2026-12-19, reviewing `rust-a-map-whose-lambda-s-value-is-a-tuple-bound-in-it-is-refused`.
Supersedes, in `tuple-is-a-form-2026-12-07.md`: "There is no type called `Tuple`", "There is no
`Tuple(…)` constructor" and "A bind of one binds it". Narrows, in
`a-tuple-shape-types-only-a-function-2026-12-16.md`, "A bind takes one value" (it holds for
positionals; named fields are below). Bears on "A List's elements are values, never tuples" in
`plover-op-args-bracketed-re-collapsed-2026-12-11.md` (Open, 1).

## Decision (the user)

- **A tuple is a control/flow structure,** not a List with a map of named fields. A name doesn't
  come to hold one by a bare literal, and no field is read off one.
- **Positionals are counted; named fields may be discarded, unless written in place.** A
  positional must meet a receiver (a name, `_`, or `...`). A named field with no receiver is
  dropped when the value came from elsewhere (a reply). One written in the same expression and
  received by nothing is a discarded value, and an error.

  ```brevity
  t = (c, k: 2)         \ error: 'k: 2' is written and nothing receives it
  two = () -> (1, k: 2)
  a = two()             \ a = 1; two's k is dropped
  ```

- **`Tuple(…)` builds a tuple a name holds.** If a tuple is bound, it has a type: `Tuple`.

  ```brevity
  t = Tuple(c, k: 2)
  ```

- **A tuple has no accessors:** neither `t.k` nor `t[0]`.
- **Structuring, merging and destructuring stay,** and are needed: spread into args, a reply or a
  constructor; a merge; a destructure, its rest included.

  ```brevity
  f(...t)
  return ...t, z: 3
  x, :k = ...t
  a, :k, ...more = two()
  ```

- **`Tuple` is the supertype of every term.** A term is a tuple with a name, declared fields and
  constraints.

## Follows (to confirm)

- **Typing runs upward only.** A term is a `Tuple`; a `Tuple` is no term
  (`a-tuple-shape-types-only-a-function-2026-12-16.md`, "A tuple is no term", stands).

  ```brevity
  term Pos(x: Integer, y: Integer)
  p = Pos(x: 1, y: 2)
  t Tuple = p                 \ a term is a Tuple
  q Pos = Tuple(x: 1, y: 2)   \ refused: construct it, Pos(x: 1, y: 2)
  ```

- **Accessors are the subtype's.** A term declares its fields, so `p.x` stands; `Tuple` declares
  none, so a `Tuple`-typed name has none, even holding a term.
- **Merges work on terms, as tuples:** `Pos(...p, y: 5)`, `Tuple(...p, z: 3)`.
- **A destructure's rest is a `Tuple`:** `more` above holds what is left, named fields included.
- `Tuple` is a type a param or name may be written with (`(v Tuple) -> …`), taking any term or a
  `Tuple(…)`. A raw shape as a name's type stays refused (2026-12-16).

## Open

1. **A List of tuples.** A term is a `Tuple` and `List[Pos]` stands, so 2026-12-11's "a List's
   elements are values, never tuples" can't stand as written. Is `List[Tuple]` / `[Tuple(1, 2)]`
   allowed? Settled for one case (the user, 2026-12-20): a map whose function replies a literal tuple
   (`(c Text) -> (c, k: 2)`) is refused, never a `List[Tuple]`: the literal is no `Tuple(…)`. A List's
   element is one value, and a literal of several values, or a call replying several, isn't one.
2. **A rest param: `Tuple` or List?** The user, earlier the same day: "`...args` → List". A
   `Tuple` keeps named args through a rest; a List takes positionals only.
3. **A cell of `Tuple`** (`c *Tuple`). 2026-12-07 refused a tuple as a cell's type: state that is a
   group of values takes a named type.
4. **Equality and interpolation** of a `Tuple` (`Tuple(1, 2) == Tuple(1, 2)`, `"#{t}"`), as terms
   have them.
5. **The wire.** A `Tuple` sent to another actor goes out as its shape (2026-12-07), and a term
   as its own type.

## Reasons

- A bare literal bound to a name made a tuple a value by accident, and the targets held it as a
  List plus a map (`['a', { k: 2 }]`), which invited accessors.
- A reply's named fields are what the callee offers; a caller may ignore what it didn't ask for.
  A literal's named field has no other reader, so one that nothing receives is dead.
- Merging and destructuring need a tuple held somewhere (`...more`); an explicit `Tuple(…)` and a
  type for it say where.
