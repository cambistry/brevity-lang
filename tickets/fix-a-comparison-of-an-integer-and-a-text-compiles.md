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
