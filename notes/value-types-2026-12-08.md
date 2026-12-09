# Value types: `value` declares one; "type" covers values and actors (2026-12-08)

Its keyword is `term`, not `value`: `term-declares-a-value-type-2026-12-08.md`.

Decided with the user. Supersedes, in `type-keyword-and-actor-scoped-types-2026-11-13.md`, "the
literal keyword `type` declares a type". The rest of that note (where a type is declared, its
address and identity, nesting) stands, for value types.

## The decision

- **"Type" is the umbrella:** it covers values and actors alike. A class name is a type
  (`c Counter`, `&Counter`, `*Counter`), as a value type's name is, and the two share one
  namespace. Notes, docs and errors say "type" for either.
- **A value type is declared with `value`:**

  ```brevity
  value Point(x Integer, y Integer)
  value Lines(Text) {
    @lines = self(t) -> …
    set @lines = (ls self, xs List[Text]) -> …
  }
  ```

  A value travels by value: copied, compared by its content, with no identity. The core scalars
  (`Integer`, `Text`, `Boolean`) are value types too.
- **An actor type is declared as it is,** with no keyword: `Counter = *(start Integer) -> { … }`.
  It travels by reference: what a message carries is its address. An address is itself a value,
  but it isn't the actor; the actor is what it names.
- **`type` is no keyword.** It becomes an ordinary identifier (a field or a param may be named
  `type`).

## Why `value`

The user's own framing: what travels by value, not by reference. It names the semantics and pairs
with reference, which Brevity already writes for addresses (`&T`). It covers the scalars, which
`struct` and `record` don't; Swift and C# draw the same line and count `Int` and `String` as value
types. `data` (E's pass-by-copy, Haskell, Kotlin) was the other candidate: weaker on scalars
("a value of Integer" is how anyone says it). `shape` and `form` are taken (tuples).

## A value's block, and views

A value's block is its companion (`a-type-s-block-is-a-singleton-2026-12-07.md`): the one actor
involved, with an address, holding the value's views and constants; `self` in it is the type. The
board's pattern, a value read through views as a reactive filter (`columns = File[Lines](…)`,
then `columns.lines`), is a cell plus a lens:

- the companion gives pure lenses, a get `(T) -> P` and a put `(T, …) -> T`
  (`type-views-get-and-put-2026-11-28.md`), and derived reads (`@slugs`);
- the cell holding the value (`*Lines`, `File[Lines]`, `Dir[Lines]`) gives identity, writes and
  reactivity: a subscriber re-runs because the cell changed;
- a type parameter on a file actor (`File[Lines]`) names the value its bytes are read as.

The record shape (`Point(x Integer, y Integer)`) and the newtype shape (`Lines(Text)`, a value of
another value's representation with its own companion) share the keyword: both are values, the
second with one positional field.

## Rejected

- **No keyword for values,** mirroring an actor's `*`: `Point = (x Integer, y Integer)`. Free
  today (`x Integer` is no tuple entry), but `Lines = (Text)` is `Text` in parens, and
  `Lines = (Text) { … }` stands one `->` from a function: the parser would tell a declaration
  from the shape of its right side, and a typo would become another form instead of an error.
- **`struct`, `record`:** they describe fields, not the scalars.

