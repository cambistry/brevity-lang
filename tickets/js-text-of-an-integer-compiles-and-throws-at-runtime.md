---
created: 2026-12-13
commit: https://github.com/cambistry/brevity-lang/compare/main...t/js-text-of-an-integer-compiles-and-throws-at-runtime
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

## Done (2026-12-30)

On `t/a-value-that-doesn-t-fit-is-refused-as-it-compiles` (0bc52f8a3).

1. **Lowered in the front end once typed** (src/validate.js `lowerScalarConstructions`, after
   `typeProgram`): a call of `Text`, `Integer`, `Decimal`, `Float` or `Boolean` with no binding of
   its own is replaced in its place by what it is. Its own type's value is the arg itself; a Text of
   a scalar (or a union of them) is an `InterpolatedString` of it; a Decimal or a Float of an
   Integer is a `MathMethodExpr` (`to_decimal`, `to_float`). No target sees the call, so js's
   `BvObject.one`, erlang's pass-through and rust's `as` check are no longer reached for it.
2. **Every other pairing is a compile error naming what converts it:** `'Integer(…)' makes an
   Integer of an Integer only: Text may not convert, or may lose something (line 1). Convert it with
   'Math.to_integer(…)'`; a Boolean of a Boolean only; `'Text(…)' makes a Text of a scalar, and
   List[Integer] is none`; and of one value only.
3. The rule is in `notes/scalar-constructors-2026-12-30.md` (on the branch).
4. Tests: `__tests__/core_types/scalar_constructor.test.js`, every target (the ticket's file-level
   `c`, and in a body a Text of each scalar, `Integer(x)`, a Decimal and a Float of an Integer);
   `__tests__/front/core_types/scalar_constructor.front.test.js` (what each lowers to; each
   refusal). `front/functions/call_to`'s builtin call is `Blob(b)`: `Integer(3)` is no call.

### Probed

| Shape | before | with it, js / erlang / rust / browser |
|---|---|---|
| `c = "n " + Text(n)`, `@file` | js: the ticket's (`main` fa0ef06b6) | `re: 'n 2', ty: 'Text'` |
| `Text(x)`, `Text(d)`, `Text(f)`, `Text(t)`, `Text(k)` in a body | js: `ex` (the ticket's) | `'3'`, `'2.5'`, `'1.5e+0'`, `'s'`, `'true'`, each `Text` |
| `Integer(x) + 4`, `Decimal(x) + 0.5`, `Float(x) + f` | | `7` Integer, `3.5` Decimal, `4.5` Float |
| `Integer("abc")` | compiles (`main` 748ed2e87) | refused, naming `Math.to_integer` |
| `Boolean(1)`, `Text([1])`, `Text()` | compiles | refused |
| front 6002, js 5103 | | pass |
