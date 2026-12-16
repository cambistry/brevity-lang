# A tuple is a form, not a type — 2026-12-07

Follows `what-to-call-the-object-type` (ticket, 2026-12-06: the name is Tuple) and
`object-model-2026-12-02.md`. Supersedes, in that note, "An Object is a value" as a type of its
own and the `Object` spellings throughout. Its two representations stand; the open one is
left at the edges. The ticket `rename-brevity-object-to-tuple` made `Tuple` the type, constructor,
namespace and wire tag. This note keeps the name for the form and its namespace only.

## Decision (the user, 2026-12-07)

- **A tuple is a language form:** positionals, then named fields, in parens. It is the shape of
  every call's args, every reply, a destructure's source and a declared type's stored fields.
  "Tuple" names the form. There is no type called `Tuple` (nor `Object`).
- **Shapes are types.** `(Text, n: Integer)` is a type, written in the form. A declared type is a
  shape with a name and constraints (`positional-type-fields-2026-11-26.md`). (Superseded by
  `a-tuple-shape-types-only-a-function-2026-12-16.md`: a shape types a function's args and reply,
  never a bound name; a tuple a name holds takes a `term`.)
- **Parens build one.** `(1, k: 2)` is a tuple wherever a value may stand. `(5)` is `5`; `(k: 1)`
  is a tuple (the ticket's rule). There is no `Tuple(…)` constructor.
- **A bind of one binds it** (the user, 2026-12-07): `a = (x: 1, y: 2)` binds the tuple, typed by
  its shape `(x: Integer, y: Integer)`, as `b = (...a, z: 3)` binds a changed one. Taking values
  out is a destructure: `x, y = (1, 2)`, `:x = a`. `x = ...v` keeps its one-value read.
- **The wire carries shapes,** never a `'Tuple'` tag (`a-tuple-s-wire-tag-is-its-shape`).

## A tuple has no address (the user, 2026-12-07)

- **Tuples travel by value only.** A tuple is in args, replies, binds and list elements, always
  copied. It is never a cell's type, a ref param's type or a local ref's type, as a bare shape or
  open: `pos *(x: Integer, y: Integer)` and `o *Tuple` are compile errors. So it is never
  subscribed to, granted, written with `<-`, or addressed as an entry (`c[k]` into its fields).
- **State that is a group of values takes a named type.** One cell keeps the group atomic: a
  subscriber never sees a new `x` beside an old `y`.

```brevity
type Pos(x: Integer, y: Integer)
pos *Pos = Pos(x: 0, y: 0)
```

- **State with keys computed at runtime waits for Map** (`map-type-package`). Until then, a list of
  pairs: `headers *List[(Text, Text)] = [("accept", "text/html")]`, a List cell whose elements are
  tuples by value.
- **There is no open-shape type.** A shape is unknown only in a rest param (`(...args)`), and in a
  local bound from it, which takes its value's type as any untyped bind does. Everywhere else the
  shape is known.
- **No computed key on a tuple** (the user, 2026-12-07): `Tuple.put`, `get` and `has` go, with
  nothing in their place, and `Tuple` names nothing. Code that needs a computed key uses a
  declared type, a `List[(Text, Text)]`, or Map when it comes.

## Changing a tuple: construction and deconstruction (the user, 2026-12-07)

A changed tuple is a new one, built from the old with JavaScript's forms. With literal names no
`Tuple.*` call is needed.

```brevity
b = (...a, z: 3)        \ add or replace a field
c = (...a, ...b)        \ merge
d = (...a, k: 9)        \ a name given twice: the last wins
:k, ...rest = a         \ drop a field: rest is all of a but k
```

- **A spread may stand wherever parens build a tuple:** a bind, an argument, a reply, a list
  element; not only a reply (`return ...a, z: 3`).
- **Only a tuple spreads into parens** (the user, 2026-12-07): its positionals and named fields.
  A value of a core type that isn't a collection (an Integer, a Boolean) has no parts, and a
  List's spread would be a shape known only as it runs: each is a compile error, for now. A type
  may spread in a way of its own (Text into its characters, say); none does yet.
- **Positionals concatenate,** in order: `(...p, ...q)` puts `q`'s after `p`'s.
- **A named rest takes the positionals** (confirmed, the user, 2026-12-07): `:k, ...rest = a` with
  `a = (1, 2, k: 3, j: 4)` gives `(1, 2, j: 4)`.
- **The merge runs at runtime for now,** through each target's `merge` and `rest`. To revisit:
  settling it in slots at compile time where shapes are known
  (`a-merge-of-known-shapes-compiles-to-slots`).
- **A repeated name: the last wins,** as in JavaScript. Supersedes the error a reply gives today
  (`__tests__/core_types/object_names.test.js`, `@clash`). With known shapes it's settled at
  compile time.
- **A named rest in a destructure** (`:k, ...rest = a`) binds the fields not named, positionals
  included.
- So no `Tuple.*` call is needed: computed keys are Map's.

## Reasons

- It finishes what `object-model-2026-12-02.md` set out to do: a known shape compiles to slots, and
  the open representation (sorted pairs) is left at the edges only: a rest param and the wire. No cell or typed slot ever holds one, so no state, subscription or
  grant has to handle an open shape.
- A cell is an address and a tuple is a value; the rule keeps the two apart.

## Open

- Map (`map-type-package`) takes computed keys; tuples are wholly static.
- Whether a List may spread after all, as the one other open shape
  (`consider-a-list-spreading-into-parens`).
