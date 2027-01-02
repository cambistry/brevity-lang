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

## Sent back from review (2027-01-02)

The user decided what orders (notes/what-orders-2027-01-02.md): two numbers, or two Texts.
Everything else is refused as it compiles. The branch refuses two known types that differ, but still
lets through two values of one type that isn't a number or Text, and a declared type against
anything, because `known()` doesn't count a declared type:
```brevity
term Point(x: Integer, y: Integer)
@go = (p Point, q Point, n Integer, a Boolean, b Boolean, xs List[Integer], ys List[Integer]) -> {
  r Boolean = p < q
  s Boolean = a < b
  u Boolean = xs < ys
  v Boolean = p < n
  return r
}
```
| Line | main | branch | Expect |
|---|---|---|---|
| `p < q` | compiles | compiles | refused |
| `a < b` | compiles | compiles | refused |
| `xs < ys` | compiles | compiles | refused |
| `p < n` | compiles | compiles | refused |
| `n < t`, `b < n` | compiles | refused | refused |
| `n < 2.5`, `t < "b"` | compiles | compiles | compiles |

Before readying again:
1. An ordering compiles only for two numbers or two Texts. The message says so (e.g. `'<' orders two numbers or two Texts, got a Point and a Point`).
2. A declared type (a term, a class) and a Map count as known, so a term against a number is refused.
3. Front tests of each row above, one source per case.
4. Check `__tests__/` for an ordering of anything else; a test that uses one is reported, not dropped.

A canonical order for terms is a separate design question: `design-a-canonical-order-for-terms` (Inbox).

### Added (2027-01-02): a union

An operand that's a union is ordered only if every member is a number (or every member a Text,
against a Text). From the review of `fix-less-than-of-a-union-of-numbers-errors-on-js` (accepted):
```brevity
@go = (a Integer | Text) -> {
  r Boolean = a < 3
  return r
}
```
compiles on main and the branch; Expect: refused. `(a Integer | Float) -> a < 3` still compiles.
5. Front tests of both.
