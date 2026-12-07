# Type patterns: a type applied to a pattern opens it — 2026-12-06

Decided with the user on 2026-12-06. Amends `a-type-value-destructures-only-by-spread-2026-12-05.md`:
a declared type's value opens by spread, or by a type pattern. The rest of that note stands.
Settles the spelling `nested-destructuring-in-params` and `a-param-destructures-a-type-s-fields-by-spread`
waited on.

## The form

A type applied to a pattern, `Point(x, y)`, matches a value of that type and binds its fields.
It is how the value was built, run backwards: `Point(1, 2)` builds, `Point(x, y)` opens. Writing
the type's name is the ceremony a type's integrity asks for, at the place it opens.

In a param, the pattern sits in the type slot, so the param's own name, if written, binds the
whole value:

```brevity
f = (point Point(x, y)) -> …            \ point the whole value; x, y its fields
f = (Point(x, y)) -> …                  \ the fields alone
f = (p Point(x, _)) -> …                \ _ and ... as in any destructure
f = (p Point(x, ...)) -> …
f = (i Class(:meth, :const)) -> …       \ an actor's named keys, the whole kept
f = (o Object(x, y), z) -> …            \ an Object arg among others
f = (p Point(x, y) = origin) -> …       \ = is the default, as in any param
```

In a body, the same pattern on the left of a bind:

```brevity
Point(x, y) = p
T(r) = t
```

Inside a type's own functions the type is named as anywhere:

```brevity
type T(Text) {
  raw = (T(r)) -> r
}
```

## An actor's keys

Decided with the user, 2026-12-06. For an actor value `i` (a param or a local, not a dependency),
`i Class(:meth, :const)` and `:meth, :const = i` bind:

- `meth`: a function that sends to `i`. `meth(…)` is `i.meth(…)`.
- `const`: read live. Each mention reads `i`'s `@const` again, as `i.const` does, not once at the
  bind.

An actor opens only by its named keys (`:name`, `key: name`): a positional name is an error.

## Reasons

- `=` keeps one meaning in a param, its default. `((x, y) = point)` would read as a pattern slot
  defaulting to `point`; Elixir's `%Point{} = p` works only because its defaults are `\\`.
- No `@` or `as` binder for the whole (Haskell `p@(…)`, Rust `p @ …`, OCaml/F#/Python `… as p`):
  the param's ordinary `name Type` order binds it.
- The type is named where it opens, not marked by a spread that reads as collecting args.
- Prior art for the pattern itself: Haskell, OCaml, F#, Rust tuple structs, Scala and Python
  class patterns, C# positional patterns, Erlang records, Elixir structs. There, a class opens
  positionally only if declared to (`unapply`, `__match_args__`, `Deconstruct`); here, the use
  site says so.

## Open

- **The spread beside it.** Leaning: both stay. `...t` is an expression, an Object of `t`'s
  fields (also a one-field type's field, a File's content, args spliced into a call), and an
  Object destructures, so `x, y = ...t` is no destructuring form of its own. The type pattern is
  the destructuring form.
- **`(x, y) Point`**, a pattern with the type after it. Leaning: not a form; the type pattern is
  the one spelling. Given a Point, `(x, y)` alone is the error it is in a body.
- **A type pattern with its type inferred:** `(i (:meth, :const))` keeps the whole, its type
  inferred. Legal by the grammar; whether to allow it.
- **A word for a type's own name in its functions** (`raw = (type(r)) -> r`)? Leaning: not yet.
  The type's name is in scope; a word earns its place where the name isn't known (a function a
  type shares by `extend`). `Self`, the file's class, was dropped.
