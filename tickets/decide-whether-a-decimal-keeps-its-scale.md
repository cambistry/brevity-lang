---
created: 2026-12-15
---
# Decide: whether a Decimal keeps its scale

Follow-up of `every-target-writes-and-reads-a-number-by-its-lexeme`, which took the default.

Today: a Decimal holds no scale beyond its value: a literal's trailing zeros are dropped
(`parseDecimalLiteral`: `1.10` is `{ c: 11, s: 1 }`), arithmetic strips them in places (`divExact`,
`pow`), and a received `1.10` reads as `1.1`. On the wire a Decimal's lexeme has its fraction
(`2.0`, `1.1`), so its kind survives either way.

Expect: not decided.

Decide: is `1.10` a different value from `1.1` (a scale kept, as money amounts often want:
`2.50`), or the same value written two ways? If kept: literals, arithmetic (`a + b` takes the
larger scale, `a * b` the sum), equality (`1.10 == 1.1` still true?) and each target's writer.
