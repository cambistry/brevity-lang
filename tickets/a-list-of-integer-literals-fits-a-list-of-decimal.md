---
created: 2026-12-01
---
# Q: should a list of Integer literals fit a `List[Decimal]`?

From `a-list-literal-binds-to-a-scalar-typed-local`.

Today: a lone literal fits a wider number type (`x Decimal = 1`), but a list literal's elements
don't: `xs List[Decimal] = [1, 2]` is "Cannot bind 'xs List[Decimal]' to a value that is
List[Integer]", and a param typed `List[Decimal]` given `[1, 2]` is refused the same way (it
compiled before the list literal's type was known to the param check).

Expect: not decided.

Decide: whether a list literal's elements are literals too, so `[1, 2]` fits `List[Decimal]`
(and `List[Float]`) as `1` fits `Decimal`.
