---
created: 2026-12-31
branch: t/fix-a-comparison-of-an-integer-and-a-text-compiles
---
# Fix: a comparison of an Integer and a Text compiles

Found sweeping "No type for this …" for `a-bare-method-on-a-text-local-and-prepend-in-an-expression-give-internal-errors` (2026-12-31).

Problem:

```brevity
@go = (t Text, n Integer) -> {
  r Boolean = n < t
  return r
}
```

compiles, a Boolean. `+`, `-` and `*` of the same values are refused (`'+' adds numbers, or joins two Texts or two Lists, got a Text and an Integer`).

Expect: `<`, `<=`, `>`, `>=` of values of two types that aren't ordered together refused as they compile, saying the types, as `+` is.

## Done

- **The rule:** an ordering (`<`, `<=`, `>`, `>=`) is of two numbers (of one type or two: `n < d`, an Integer and a Decimal), or of two values of one type. Of two known types otherwise, it's refused as it compiles, saying both, as `+` is. Text order is left as it is: notes/peers-and-types-2026-12-07.md says no test or doc shows `<` on Text, and this fix decides nothing about it.
- **Where:** `checkOperands` in `src/validate.js` (checkTextArgsAndOperands), beside the arithmetic check, with the same reading of a known type (a scalar, a List, a function, a shape). A union, or a type not known, is left to the checks that judge them.
- **Test:** a describe in `__tests__/front/operators/call_arithmetic.front.test.js`: an Integer and a Text, a Text and an Integer literal, a Boolean and a Decimal refused; two numbers of two types, a literal, and two Texts compile. Front: 6052 pass. js: 5136 pass.

### Probed (js compile, main | branch)

| `r Boolean = …` | main | branch |
|---|---|---|
| `n < t` | compiles | `'<' orders two numbers, or two values of one type, got an Integer and a Text` |
| `t >= n` | compiles | the same, `'>='`, a Text and an Integer |
| `b < n` | compiles | the same, a Boolean and an Integer |
| `n < 2.5` | compiles | compiles |
| `n <= 3` | compiles | compiles |
| `t < "b"` | compiles | compiles |
