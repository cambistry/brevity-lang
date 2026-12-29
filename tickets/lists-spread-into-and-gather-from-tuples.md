---
created: 2026-12-23
---
# Lists should spread into and gather from tuples

Umbrella for notes/list-spread-and-gather-2026-12-23.md, to be broken out. Subsumes
`a-list-spreads-into-tuple-slots` (the List's spread into parens and the non-collection error).
Each part is decided once in the front end (notes/codegen-decides-nothing-2026-12-22.md), with
`front` tests of the lowering and runtime tests on js, erlang and rust.

Expect: all of sections 1 to 4. A code comment gives the expected result; `error` marks what should be
refused.

## 1. Gathering: a rest typed `List`

```brevity
tuple = two()                        \ (1, 2, a: 3, b: 4)
...list List = tuple                 \ [1, 2]; a and b dropped
...list List, :a, b: bob = tuple
first, ...list List = tuple
...l List = 1, 2, k: 3               \ error: k: 3 is written and nothing receives it
x List = 1, 2                        \ error: one name, two positionals
```

- An untyped rest is a tuple; a rest typed `List` is a List of the positionals left.
- Bare `List` is `List[Anything]`; `List[Integer]` checks each slot's type at compile time.
- A rest param likewise: `(first, ...rest List)`.

## 2. Scattering: a List's spread

```brevity
...tuple = ...list                   \ (1, 2, 3)
...tuple = ...list, 4                \ (1, 2, 3, 4)
a, b, c = ...list
first, ...rest List = ...list
...full List = ...list, ...list_b
(...xs, z: 3)
```

- `...t = list` is a one-slot tuple holding the list.
- Each scattered slot is typed by the element type, and tagged with it on the wire.
- A fixed-arity receiver fed a List's run (`a, b = ...list`, `f(t)` after `...t = ...list`)
  checks the count when it runs and fails there.
- A non-collection value's spread (`...n`, n an Integer) is a compile error naming the value and
  its type.

## 3. List literals

```brevity
full = [...list, ...list_b]          \ concatenation
both = [...t1, ...t2]                \ the tuples' positionals; named fields dropped
copy = [...list]
[...t1]                              \ error: a lone tuple's spread is ceremony
[t1, t2]                             \ error: a List's elements are values, never tuples
f(t1, t2)                            \ error: several tuples take `...`: f(...t1, ...t2)
```

## 4. Counting applies only where positionals are read

- A destructure or call that reads any positional (a name, `_`, `...`, a `List` rest) accounts for
  every one.
- One that reads only named fields leaves the positionals: `:a, b: bob = (1, 2, a: 3, b: 4)`;
  `f(t)` with `f` taking only named params.
- Positionals written in place and left are an error: `:a = 1, 2, a: 3`.
- `x = (a: 1)` stays an error.

Touches the same arity checks as `a-tuple-spreads-into-an-instance-method-s-args`.

## Later

Expect: Map, when it lands: `...fields Map = tuple` takes the named fields;
`...items List, ...fields Map = tuple` splits a tuple.
