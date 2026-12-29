---
created: 2026-12-17
---
# A discarded param should bind nothing: `_` takes one arg, `...` any

Follow-up of `overloads-are-tuples-b-the-semantics`.

Expect (the user, 2026-12-17): an overload's fallback is `else -> …`; `_ -> …` works too but takes
one arg only; the general form is `... -> { … }`.

Today: on the branch (and `main`) neither parses, as a clause's head or a lambda's param:

```brevity
fn = ((x Integer) -> "s", _ -> "f")        \ Unexpected token in a clause's head: DISCARD
gn = ((x Integer) -> "s", ... -> "f")      \ Unexpected token in a clause's head: ELLIPSIS
f = (_ Integer) -> 1                       \ Expected RPAREN, got DISCARD
h = (a Integer, ...) -> a                  \ refused
```

A named rest, `(...r) -> "f"`, works today.

## Work

Expect:

- `_` is a param that binds nothing, one arg of any type (`_ Integer`, of that type); bare
  (`_ -> …`), in parens and among other params, in a lambda and a clause.
- `...` is a rest that binds nothing, `(..._)` as `else` is lowered; bare `... -> …` and in parens.
- Runtime tests on every target, the fallback shapes in an overload among them.
