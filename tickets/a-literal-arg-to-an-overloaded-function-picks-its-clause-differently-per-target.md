---
created: 2026-12-10
---
# Fix: an overload's clause is picked differently per target, and a Text clause beside an actor type's fails

Follow-up of `typed-tree-one-assignability-function` (2026-12-10).

Problem: on `main` and on that branch alike, the targets disagree:

```
first = (x Decimal) -> "decimal"
first << (x Integer) -> "integer"
@c = { return first(2) }       \ js: "integer"; erlang: "decimal"

kind = (x Text) -> "text"
kind << (x Decimal) -> "decimal"
@a = { return kind(2) }        \ js: raises; erlang: "decimal"
```

Erlang's `Decimal` clause takes an Integer at run time; js's doesn't. The compile-time check
passes both: overload choice takes a literal as its own type, and a clause it can't judge is a
"maybe".

Expect: the same clause on every target, compiled and run. The compiler chooses statically and writes
the literal as the chosen clause's type, so every target dispatches alike; `kind(2)` then replies
"decimal" everywhere, or is refused if widening is left out of overload choice. Which clause isn't
decided.

Decide: which clause a literal picks. The literal rule (notes/typed-tree-2026-12-09.md, "Rules
settled"; `src/assignable.js`) widens a literal written where one type is declared. Among clauses,
it is open:
- its own type's clause first, wherever it stands, then the first that takes it by widening; or
- the first clause that takes it, by its own type or widening ("first match wins").

## From `an-overload-of-text-against-an-actor-type-fails` (merged 2026-12-29)

_Fix: an overload of Text against an actor type fails_

Found reviewing `an-element-appended-inside-a-function-arrives-as-its-address-text`.

Problem: a call to an overload with a `Text` clause and an actor type's clause fails, given the
actor, on `main` too, at file level as in a function:

```brevity
Box = (n Integer) -> *{
  @n = { return n }
}
kind = (x Text) -> "text"
kind << (x Box) -> "box"
top = Box(1)
@file = () -> kind(top)
```

`@file` replies `ex: { file: "error" }` (js). Overloads between two actor
types pass (`__tests__/functions/overload_in_process.test.js`), as does `Text` against `Integer`.
Other targets not probed.

Expect: `@file` replies `"box"`.

## Merged from

- `an-overload-of-text-against-an-actor-type-fails`

Each holds its own history. Title before the merge: _Fix: a literal arg to an overloaded function picks its clause differently per target_.
