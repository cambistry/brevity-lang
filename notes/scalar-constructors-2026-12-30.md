# Scalar constructors (2026-12-30)

The user, 2026-12-29, on `js-text-of-an-integer-compiles-and-throws-at-runtime`.

## Decision

- **A builtin scalar type's name, called, is a value constructor:** `Text(x)`, `Integer(x)`,
  `Decimal(x)`, `Float(x)`, `Boolean(x)`, of one value, at file level and in a body alike.
- **It takes what always converts:**
  - a value of its own type, which it is (`Integer(7)` is `7`);
  - for a Text, a value of any scalar (Integer, Text, Decimal, Float, Boolean, or a union of them),
    the Text interpolation gives (`Text(n)` is `"#{n}"`);
  - for a Decimal or a Float, an Integer (Math's `to_decimal`, `to_float`).
- **Any other is a compile error naming the function that converts it** (`Math.to_integer`,
  `Math.to_float`, `Math.to_decimal`): that conversion can fail (`"abc"`) or lose something
  (`2.75`). A Boolean is made of a Boolean only, and a Text of no value that isn't a scalar.
- **It lowers to what it is,** in the front end, once typed: the value, the interpolation, or the
  Math conversion. No target sees a scalar constructor's call.

## Open

- `Blob(…)`, `GraphemeText(…)` and `List(…)` are calls of their own, outside this rule.
