# A List spreads into a tuple; a typed rest gathers one (2026-12-23)

The user, 2026-12-23. Settles `consider-a-list-spreading-into-parens` and the design of
`a-list-spreads-into-tuple-slots`. Supersedes, in `tuple-is-a-form-2026-12-07.md`, "a List's spread
would be a shape known only as it runs: … a compile error, for now", and, in
`a-type-value-destructures-only-by-spread-2026-12-05.md`, "A scalar or a List has no fields" for
a List. Narrows, in `tuple-is-the-supertype-of-terms-2026-12-19.md`, "Positionals are counted"
(below), and settles its Open 2 (a rest param: `Tuple` or List). Narrows, in
`tuple-is-no-type-2026-12-23.md`, "a lone `...t` that structures nothing" to a tuple's spread.

## Decision

The two differ by type. A tuple's slots are each typed and counted at compile time; a List's run
is one element type, its length known only when it runs. The conversion is written where the run
meets: a `List` on a rest gathers, a `...` on a List scatters.

### Gathering: a rest typed `List`

```brevity
tuple = two()                        \ (1, 2, a: 3, b: 4)
...list List = tuple                 \ [1, 2]; a and b are dropped (they came from elsewhere)
...list List, :a, b: bob = tuple
first, ...list List = tuple
...l List = 1, 2, k: 3               \ error: k: 3 is written and nothing receives it
x List = 1, 2                        \ error: one name, two positionals
```

- An untyped rest is a tuple; a rest typed `List` is a List. A rest param likewise:
  `(first, ...rest List)`.
- Bare `List` is `List[Anything]`. `List[Integer]` checks each slot's type.
- Only a rest gathers. A one-name bind typed `List` takes one positional, as every one-name bind
  does, so `x List = list` binds the list and never gathers it into `[[…]]`.

### Scattering: a List's spread

```brevity
list = [1, 2, 3]
...tuple = ...list                   \ (1, 2, 3)
...tuple = ...list, 4                \ (1, 2, 3, 4)
a, b, c = ...list
first, ...rest List = ...list
...full List = ...list, ...list_b
```

- A List is a whole, read as parts only when spread, as a term is (2026-12-05). `...t = list`
  is a one-slot tuple holding the list.
- Each scattered slot is typed by the List's element type, and tagged with it on the wire; the
  count is the value's.
- A receiver of fixed arity fed a List's run (`a, b = ...list`, `f(t)` after `...t = ...list`)
  checks its count when it runs and fails there. Tuples whose shapes are known keep their
  compile-time slots.

### List literals

```brevity
full = [...list, ...list_b]          \ concatenation
both = [...t1, ...t2]                \ the tuples' positionals; their named fields dropped
copy = [...list]
[t1, t2]                             \ error: a List's elements are values, never tuples
```

- More than one tuple takes `...`, in a List literal and in args alike: `f(...t1, ...t2)`, never
  `f(t1, t2)`.
- A lone tuple spreads by standing (`f(t)`), so `[...t1]` is ceremony, and refused.

### Counting applies only where positionals are read

- A destructure or a call that reads any positional (a name, `_`, `...`, a `List` rest) accounts
  for every one.
- One that reads only named fields leaves the positionals alone:
  `:a, b: bob = (1, 2, a: 3, b: 4)`, and `f(t)` with `f` taking only named params.
- Positionals written in place and left are dead values and an error, as named fields are:
  `:a = 1, 2, a: 3`.
- `x = (a: 1)` stays an error: it reads a positional that isn't there.

### Map (when it lands)

The same forms take the named fields and leave the positionals: `...fields Map = tuple`. Typed
rests split a tuple: `...items List, ...fields Map = tuple`.

## Reasons

- The type on the rest says what the run becomes; the spread on the source says a whole is read
  as parts. Neither form's meaning depends on its operand's type.
- A one-name bind keeps its one meaning, so a List-typed name is never ambiguous between holding a
  List and gathering one.
- Runtime arity failures for List runs leave known tuple shapes their compile-time slots.
