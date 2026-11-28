---
created: 2026-11-28
---
# Fix: a one-name destructure takes the first of several fields

Problem: `(x) = v` binds `v`'s first positional even when `v` has more than one positional
field, or any named fields. The rule is that a single name takes the first positional only
when there is exactly one positional and no named fields. Probed 2026-11-28 (js); each binds
`x` to 1:

```brevity
type Point(Integer, Integer)
type N(Integer, k: Integer)

(x) = Point(1, 2)
(x) = N(1, k: 2)
o Object = Object(1, 2)
(x) = o
```

Problem: `(x,) = v` takes a positional prefix (`posTrailing` in
`__tests__/core_types/structure.test.js`). `x, _ = v` already says the same thing and works today,
at any arity (`P3(1, 2, 3)` gives 1). `x, ... = v`, the clearer spelling, is a parse error in a body
("Expected IDENT, got EQUALS"), though `use double: _, ... = Math` takes it in a DI destructure.

Expected:
- `(x) = v` binds the one positional only when `v` has exactly one positional field and no
  named fields (`(x) = One(7)` stays). Otherwise it is a compile error where it's met. To keep
  the whole value, write `x Point = p`.
- `(x,)` is not a destructure form. It fails as an ordinary parse error, with no detector.
  `posTrailing` becomes a test that it errors.
- `x, ... = v` takes the first positional and leaves the rest, positional and named, at any
  arity. It is the preferred spelling of a prefix.
- `x, _ = v` keeps working at any arity: the `_` says it is a destructure.
- Every target.

Decide: where `v`'s shape isn't known at compile time (an `Object`, as above), whether the
destructure fails at run time or is a compile error until the shape is known.
