---
created: 2026-12-02
---
# Contemplate `*(params) -> expression`, a constructor of one expression

Follows `lineal-rework`, whose brief listed

```
*(
  params
) ->
single_expression   \ not sure how much use this is!
```

and `*() -> single_expression`, beside `*(params) -> { body }` and `*(params) -->`. It wasn't
built: after a constructor's `->`, only `{` is read (notes/lineal-bodies-2026-12-02.md, Open).

Consider what a constructor whose body is one expression would mean, and whether it earns a
form:
- A class with one member, written without braces (`C = *(n Integer) -> @get = () -> n`)?
- A constructor block of one statement (`C = *(n Integer) -> log(n)`)?
- A value the construction replies, though a constructor's block returns none ("A constructor
  block returns no value: 'return' here stands alone")?
- The parallel with functions, where `-> expression` is the one-line body, and with
  `actor -> statement`, the one-statement singleton, which exists.

Decide: a form and its meaning, or no form (`*(params) ->` then anything but `{` stays an error).
