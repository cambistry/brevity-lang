# `?` marks a slot, not a type (2026-12-26)

Decided with the user, 2026-12-26. Supersedes `nullable-type-suffix-2026-12-01.md`'s "`T?` is
`T | null` in every position a type is written", and `optional-params-2026-12-04.md`'s "a nullable
type defaults to null unwritten". The rest of both stands, the bracketed display of optional
groups included.

## Decision

- **`?` is sugar on a slot:** `x T?` is `x T | null = null`. The slot is nullable and may be
  left out. Both spellings are legal and mean the same thing.

  ```brevity
  f = (x Integer?) -> ()               \ x Integer | null = null: optional
  f = (x Integer | null) -> ()         \ nullable, required
  f = (x Integer?, y Integer?) -> ()   \ both optional
  f = (x Integer?, y Integer) -> ()    \ both required: x takes null, its default unusable
  ```

- **A nullable slot without `?` has no default.** `x Integer | null` must be passed, though it
  may be passed `null`. Any other default is written as usual: `x Integer | null = 0`.
- **A union takes `?` whole:** `x (Integer | Text)?`. A `?` on a member is a compile error
  (`x Integer? | Text`, `x Integer | Text?`): the default belongs to the slot, and a member's
  mark would give one slot several spellings.
  - `x (Integer)?` is accepted, as `x Integer?`.
  - `x (Integer | null)?` is refused: the `?` brings the null.
- **Only in slots:** a param, positional or named, a type field and a destructure slot. A type
  written anywhere else spells null out: function types `(Integer | null) -> ()`, generics
  `List[Text | null]`, return types `: Text | null`. Shown types, interface text and messages
  show `| null` too: `(x Integer?) -> ()` shows as `([Integer | null]) -> ()`.
- **A positional `?` slot that a required positional follows stays required,** as before: its
  default couldn't be used. It still takes null.

## Destructure

A destructure is a param list over a reply, so its slots take the same rule:

```brevity
x, y Integer? = one_or_two()     \ y is null when the reply has one value
```

An untyped `y?` is no such slot: the lexer reads a trailing `?` as part of a name (`empty?`).

## Reasons

- A required nullable slot had no spelling unless a required slot followed it.
- TypeScript draws the same line: `x?: T` may be left out, `x: T | undefined` may not.
- One meaning for `?`, written only where something may be omitted, so each type keeps one
  canonical form. The uneven look is the price of that.

## Open

- **A destructure slot's other defaults:** `x, (y = 0) = one_or_two()` was floated, not settled.

- **A reply with an optional tail.** The arity rule (`tuple-2026-12-06.md`: a destructure
  accounts for every positional value) leaves a defaulted destructure slot either filled or
  refused, unless a reply's type can say its tail may be missing: `() -> (Integer, [Integer])`,
  mirroring the param brackets. What produces one (an `if` whose branches give one value and
  two?) is undecided.
- **Parsing `x (A | B)?`:** a slot type that opens with `(` reads as a function type today. The
  parser has to tell it from `x (A, B) -> C` by what follows the `)`. Whether a parenthesized
  union parses in a type at all isn't checked.
- **A cell declared with `?`** (`x *Text?`) could mean "starts null" if a cell can be declared
  without a value; otherwise it falls under the ban.
