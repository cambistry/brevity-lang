---
created: 2026-12-28
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-tuple-bound-to-a-union-name-is-refused-only-as-it-runs
---
# Fix: a Tuple bound to a union name is refused only as it runs

From `the-lowered-tree-carries-each-dynamic-arg-s-and-untagged-reply-s-wire-tag` (2026-12-28).

Problem:

```brevity
@body = (c Boolean) -> {
  x Integer | Text = if (c) (2, k: "c") else "s"
  return x
}
```

It compiles. Given `true`, every target refuses at the `as` check, js and erlang with "as Integer |
Text: got a tuple", rust with "… got List".

Expect: refused at compile time. A name can't be typed by a tuple shape, so no union holds a Tuple:
a Tuple's type is known here. Until then, rust's refusal should name it as the others do.

## Done (2026-12-30)

On `t/a-value-that-doesn-t-fit-is-refused-as-it-compiles` (4048edd1c).

A typed bind or a cell's write whose value is an `if` has each branch's value checked for a tuple
(src/validate.js `refuseTupleBranches`, by `valuesGiven`: a branch's value, an `else if`'s
branches in turn). One whose type is a shape is refused, as a tuple written for the name is:
`Cannot bind 'x Integer | Text' to a value that is (Integer, k: Text)`. It runs wherever the
declared type is (a scalar's bind included, which the whole-value check skips for a comparable
type). Anything takes a tuple by its shape, an untyped name holds one (`(…) | null`), and a shape
declared is checked against the shape: all three are left as they were, as `tuple_in_anything`
and the tuple-slot tests have them.

The ticket's "until then, rust's refusal should name it": moot, no such program compiles.

Tests: `__tests__/front/core_types/one_value_places.front.test.js`, three cases (the ticket's
union bind; a later branch of a scalar bind; a cell's write).

### Probed

On js, before (`main` 748ed2e87) and with it:

| Shape | before | with it |
|---|---|---|
| `x Integer \| Text = if (c) (2, k: "c") else "s"` | compiles; refused as it runs | `Cannot bind 'x Integer \| Text' to a value that is (Integer, k: Text)` |
| `x Integer = if (c) 3 else if (!c) 4 else (2, 4)` | compiles | `… 'x Integer' to a value that is (Integer, Integer)` |
| `x <- if (c) 1 else (2, 3)`, `x *Integer` | compiles | `Cannot set 'x *Integer' …` |
| `x Integer = if (c) 3 else 4` | compiles | compiles |
| `x Anything = if (c) (2, k: "c") else 3` | compiles | compiles (a tuple in Anything goes by its shape) |
| front 5996, js 5102 | | pass |
