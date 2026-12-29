---
created: 2026-12-13
---
# Fix: `Text(n)` of an Integer isn't converted, and fails in a body on js

Problem: a builtin type's constructor (`Text(…)`, `Integer(…)`, `Decimal(…)`, `Float(…)`,
`Boolean(…)`) is typed as its type whatever it's given, and nothing converts or checks the value.
All 25 pairings of the five compile. As run on js, and read in the code generated for erlang and
rust (2026-12-29, `main` fa0ef06b6):

- **js, a public constant:** `@r = Text(5)` replies `re: 5, ty: 'Text'`; `@r = Integer("abc")`
  replies `re: 'abc', ty: 'Integer'`. A wrong value under a tag it doesn't fit.
- **js, in a body:** every one is `ex: { go: "error" }`, `Integer(7)` and `Text(x)` of a Text
  included. `BvObject.one` is given the value itself as a tuple (the first fault seen, at file level:
  `Cannot read properties of undefined (reading 'length')`). `Decimal(n)` names an undeclared
  `Decimal`.
- **erlang** passes the value through unconverted, tagged as the constructor's type.
- **rust** puts it through an `as` check, so another type's value is refused as it runs.

```brevity
n = 2
c = "n " + Text(n)
```

Expect (the user, 2026-12-29): it's a form, a value constructor. `Text(x)` works for an Integer, a
Decimal and a Float at least, giving the Text that interpolation (`"#{x}"`) gives, at file level and
in a body, on every target. `Integer(7)`, a value of its own type, works wherever it stands.

Expect, the other pairings (the user, 2026-12-29): a constructor takes what always converts: its own
type; a Text of any scalar; a Decimal or a Float of an Integer. Any other is a compile error naming
the function that does it (`Math.to_integer`, `Math.to_float`, `Math.to_decimal`), since it can fail
(`"abc"`) or lose something (`2.75`).
