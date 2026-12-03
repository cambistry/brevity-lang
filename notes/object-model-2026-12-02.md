# The Object model: one value, two representations — 2026-12-02

Decided in discussion (the user). Builds on `positional-type-fields-2026-11-26.md` (a declared
type is an Object with constraints) and `object-values-keep-their-tags-2026-12-01.md` (an
Object's values keep their tags), which stand. Map, for keys that aren't Text, is separate work.

## The value

- **An Object is a value:** an ordered run of positional values, then a set of named fields. It
  is immutable; an update makes a new Object, as `List.append` makes a new List. A cell holds one
  and is updated by replacing it (`obj <- Object.put(obj, k, v)`, or `obj.put!(k, v)` by the cell
  rule of `type-namespaces-settled-2026-11-27.md`).
- **A field's name is Text.** Names are unique and unordered. The canonical order is sorted by
  name: every target emits named fields in it, on the wire, in printing and in comparison.
- **Absent is not null.** A field is present, possibly holding `null`, or absent. A destructure
  of an absent field fails unless it marks the field optional (`? key`). A read of an absent
  field (`o.a`) is `null`.
- **Computed keys are allowed.** `Object.put(o, k, v)` and `Object.get(o, k)` take a Text `k`
  computed at runtime, and `Object.has(o, k)` stays.

```brevity
obj *Object = Object(key: "val")
append! = (k Text, v Text) { obj <- obj.put(k, v) }
```

## Two representations, chosen by the static type

The programmer sees one Object. The compiler holds it one of two ways, and the static type says
which, so no operation branches on the representation at runtime.

- **A known shape** (`(Text, n: Integer)`, a declared type, a call's arguments, a reply whose
  shape is known) compiles to **slots**: the values passed and read directly. No container is
  built.
- **An open `Object`** (a value typed `Object`, an `Object` cell, the result of a computed
  `put`) is held as **sorted pairs** with unique names, the positionals before them.

The representation changes only where the type does:

- **Widening** (a shaped value passed or stored as an `Object`): slots become pairs. It always
  succeeds.
- **Narrowing** (an `Object` destructured, passed to a typed param, or converted with `as`): the
  pairs are checked and become slots, failing as a destructure or `as` fails today.

What a `put` gives:

- A literal name keeps the shape known: `o.put("key", v)` on a shape holding `key` gives the same
  shape; on one without it, the shape plus `key`. Slots either way.
- A computed name makes the result an open `Object`.

An Object is built as a container only at the edges: the wire, a `...` spread into an unknown
shape, an `Object`-typed value, a message whose shape isn't known.

## Per target (open `Object`)

- **JS:** the positionals, and a plain object whose names are added in canonical order (names
  that are never integer-like keep their insertion order, and objects of one shape share a hidden
  class).
- **Erlang:** `{Pos, Map}`, as today: a map of 32 or fewer keys is already stored as sorted pairs.
- **Rust:** a sorted `Vec<(Name, Value)>`, `Name` a `Cow<'static, str>` so names written in the
  source are never copied. Replaces the `serde_json::Map` (`BTreeMap`) and its `String` keys.

## The wire

Unchanged: the entry list (positionals, then one trailing object of named fields), whichever
representation sent it, with named fields in canonical order. A receiver unpacks by the shape the
compiler knows or by the message's `ty`, never by looking at the value: the guesses in `pack`
(a trailing map is the named part unless it holds `__type`, is an actor ref or a cons cell) go.

## Why

- **The cost is the container, not the hash.** Today every local call, destructure and lambda
  passed to `List.map` packs an Object and unpacks it (`BvObject.pack`, `BvObject.one`). A known
  shape needs no container at all.
- **One type keeps the language simple.** A split (a static Structure beside a dynamic Object) was
  considered: it makes a programmer choose, and convert, where the compiler can.
- **The static type already marks every boundary,** so the representation can follow it without
  runtime checks, unlike a JS engine's, which switches representation as a program runs.
- **A canonical order** makes equality, printing and the wire the same on every target. Today JS
  keeps insertion order, and Rust and Erlang sort.

## Open questions

- **Positionals in an open Object.** Leaning: allowed, as the same data shape; computed keys
  reach named fields only.
- **`Object.get(o, k)` on a known shape.** It doesn't change the shape, so it could compile to a
  switch over the shape's names and stay on slots. Leaning: allowed.
- **A spread that repeats a name** (`(...a, ...b)` with a name in both). Error, or the later one
  wins as an update (which `<|` may already cover).
- **`o["a"]` with a literal key** compiles today as another spelling of `o.a`. Leaning: remove it,
  so brackets mean a computed key (List, Map, a declared `[]`).
- **Which names are fields:** whether a name ending `?` or `!` (`keyword-names-2026-12-01.md`) or a
  quoted one (`"data-id"`) can be.

## Implemented: `put` and `get` (object-put-and-get-take-a-computed-key)

- `Object.put(o, k, v)` and `Object.get(o, k)` take a Text `k`; an Integer is a compile error
  (`Object.has` alone takes an index). On an `Object` cell, `obj.put(k, v)` and `obj.get(k)` are
  the calls on its value, and `obj.put!(k, v)` is `obj <- Object.put(obj, k, v)`.
- Static types, by a name written in the source: `get` gives the field's type in a declared or
  anonymous shape; `put` keeps a declared type that holds the name, and otherwise gives the shape
  plus the name. A computed name: `get` is `Anything`, `put` an open `Object`.
- Until slots: a `put` that keeps a declared type copies its value with the field set; any other
  gives an Object container, its names in canonical order. A `put` replied whole replies its
  entries, as a local Object does. A call given to an Object function is its whole reply.
