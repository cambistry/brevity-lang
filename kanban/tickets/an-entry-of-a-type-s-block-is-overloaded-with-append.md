---
created: 2026-11-28
---
# An entry of a type's block should take more clauses with `<<`

Today: in a type's block, `from = (xs List[Text]) -> …` then `from << (t Text) -> …` fails with
"'Lines__from' << used before 'Lines__from' is defined with '='". The hoist renames each entry
to `T__name` (`src/type_namespaces.js`), and the `<<` clause misses the entry it appends to.

Want: an entry is an ordinary function, so a list of clauses (`notes/type-namespaces-2026-11-25.md`,
"Entries can be clause lists"). `Lines.from(list)` and `Lines.from(text)` each reach their clause,
as `Ticket.from` is overloaded on what it's built from. This is how a cell is overwritten from
another type (`ls <- Lines.from(list)`), with no `set` in the type's block
(`a-type-s-block-declares-no-set`).

- `<<` on an entry of the same block appends a clause; `<<` before its `=` stays an error.
- Also through `:from = Lines` and `|>`.
- Every target.
