# `T?` is `T | null`, null where a slot is left out (2026-12-26)

Decided with the user, 2026-12-26. Supersedes `optional-params-2026-12-04.md`'s "a nullable type
defaults to null unwritten", and refines `nullable-type-suffix-2026-12-01.md`'s "`T?` is `T | null`
in every position a type is written" (a union takes `?` whole). The rest of both stands, the
bracketed display of optional groups included.

## Decision

- **`?` is sugar on a whole type:** `T?` is `T | null`, written anywhere a type stands: params,
  fields, destructure slots, declarations, cells, generics (`List[Integer?]`), function types,
  return types.
- **Where a slot may be left out, `?` makes it null when it is:** a param, positional or named,
  a type field, a destructure slot, a function type's slot. `x T?` there is `x T | null = null`;
  both spellings are legal and mean the same.

  ```brevity
  f = (x Integer?) -> ()               \ x Integer | null = null: optional
  f = (x Integer | null) -> ()         \ nullable, required
  f = (x Integer?, y Integer?) -> ()   \ both optional
  f = (x Integer?, y Integer) -> ()    \ both required: x takes null, its default unusable
  ```

  In a generic's argument nothing is left out, so `?` there is the union alone.
- **A nullable slot without `?` has no default.** `x Integer | null` must be passed, though it
  may be passed `null`. Any other default is written as usual: `x Integer | null = 0`.
- **A function type's slot reads as a param's:** `(Integer?) -> ()` is `([Integer | null]) -> ()`,
  the type of `(x Integer?) -> ()`. `(Integer | null) -> ()` has a required slot.
- **A union takes `?` whole:** `(Integer | Text)?`. A `?` on a member is a compile error
  (`Integer? | Text`, `Integer | Text?`): a slot's default would otherwise have several
  spellings.
  - `(Integer)?` is accepted, as `Integer?`.
  - `(Integer | null)?` is refused: the `?` brings the null.
- **A declaration only declares.** A bare `t Text?` gives `t` its type, as `t Text` does, and
  binds nothing. A local or cell that starts null says so: `t Text? = null`.
- **Shown types write `?`:** a union with null shows as `T?` or `(A | B)?`, its optional slots
  bracketed: `(x Integer?) -> ()` shows as `([Integer?]) -> ()`.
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
- `?` keeps one meaning everywhere: nullable, and null where a slot is left out; where none can
  be, that half doesn't apply. Only a slot's several spellings (a member's `?`) are refused.
- A declaration that bound null would make a type edit a value edit. A declaration may follow
  its name's bind, so adding `t Text?` to `t = load()` would null `t`; widening `t Text` to
  `t Text?` would add a bind, narrowing it back drop one. A param's default stands for an arg a
  caller left out; a local has no caller, and starting it null is a value, written as one. A
  line without `=` declares; a line with one binds. Kotlin draws the same line (a nullable
  `var` says `= null`).

## Open

- **A reply with an optional tail.** The arity rule (`tuple-2026-12-06.md`: a destructure
  accounts for every positional value) leaves a defaulted destructure slot either filled or
  refused, unless a reply's type can say its tail may be missing: `() -> (Integer, [Integer])`,
  mirroring the param brackets. What produces one (an `if` whose branches give one value and
  two?) is undecided.
- **A reply's slot left out.** A reply is a tuple as args are, so `: (ack: Text?)` is a slot; a
  named reply field left unset replying null is coherent, and undecided.
- **A destructure slot's other defaults:** `x, (y = 0) = one_or_two()` was floated, not settled.
- **Parsing `(A | B)?`:** a type that opens with `(` reads as a function type today. The parser
  has to tell it from `(A, B) -> C` by what follows the `)`. Whether a parenthesized union
  parses in a type at all isn't checked.
