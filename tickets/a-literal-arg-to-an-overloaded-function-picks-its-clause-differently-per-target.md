---
created: 2026-12-10
---
# A literal arg to an overloaded function picks its clause differently per target

Follow-up of `typed-tree-one-assignability-function` (2026-12-10).

On `main` and on that branch alike:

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

The literal rule (notes/typed-tree-2026-12-09.md, "Rules settled"; `src/assignable.js`) widens a
literal written where one type is declared. Among clauses, which one a literal picks is open:
- its own type's clause first, wherever it stands, then the first that takes it by widening; or
- the first clause that takes it, by its own type or widening ("first match wins").

Either way the compiler chooses statically and writes the literal as the chosen clause's type, so
every target dispatches alike; `kind(2)` then replies "decimal" everywhere, or is refused if
widening is left out of overload choice.

Want: the decision, then the same clause on every target, compiled and run.
