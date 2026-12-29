---
created: 2026-12-26
---
# `T?` should default a slot to null, and `T | null` shouldn't

notes/nullable-slot-suffix-2026-12-26.md.

Today: any nullable param or field without a default gets `null` as its default, however its
type is written (`nullable` in `src/type_defaults.js`: any union holding null). So
`(x Integer | null) -> ()` may be called without `x`. A `?` on a union's member is legal
(`Text? | Integer`, nullable-type-suffix-2026-12-01.md).

Expect:
- Only a slot written with `?` defaults to null: a param, positional or named, a type field, a
  destructure slot, a function type's slot. `x Integer | null` is required, and may be passed
  null. `x Integer | null = null` stays legal, the same as `x Integer?`.
- A union takes `?` whole: `(Integer | Text)?`. A `?` on a member (`Integer? | Text`) is a
  compile error; `(Integer)?` is `Integer?`; `(Integer | null)?` is refused.
- `?` stays legal wherever a type stands (generics, return types, declarations, cells), as
  the union alone where no slot can be left out.
- A function type's slot reads as a param's: `(Integer?) -> ()` is `([Integer?]) -> ()`;
  `(Integer | null) -> ()` has a required slot.
- A bare declaration only declares: `t Text?` binds nothing, as `t Text` doesn't.
- A typed destructure slot with `?` is null when the reply lacks it:
  `x, y Integer? = one_or_two()`, as far as the arity rule allows (the note's Open: a reply
  with an optional tail).
- Shown types write `?` for a union with null: `T?`, `(A | B)?`.
- `__tests__/types/index.md`'s lines on `T?` and nullable defaults restated.

Find:
- Whether `(A | B)?` parses as a type, apart from a function type `(A, B) -> C`.
- How a function type's `?` slot is read and shown today.
- Every test and fixture with a nullable slot written `| null` that is called without it, and
  every member `?`: each made `?` on the whole, or given its arg.

Tests: `front` tests for each rule above (a `| null` slot required, a `?` slot defaulted, a
member's `?` refused, `(A | B)?` defaulted, a function type's slot); a runtime test on every
target that a `?` param omitted arrives as null and a `| null` param omitted is refused.
