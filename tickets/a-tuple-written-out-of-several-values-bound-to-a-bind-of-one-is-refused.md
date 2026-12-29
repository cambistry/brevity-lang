---
created: 2026-12-24
---
# Fix: a tuple written out of several values, bound to a bind of one, isn't refused

Seen in the review of `the-lowered-tree-carries-each-slot-s-wire-tag`, on `main` too.

Problem: this compiles:

```brevity
@v = {
  x Anything = ((a: 1), 2)
  return v: x
}
```

A bind of one value takes a Tuple of two. js drops the `2` (`re: {v: {a: 1}}`); erlang and rust fail
at run time (`'x': the destructure got 2 values for 1`). The front end already refuses the same of a
call (`'twoValues()' replies 2 values, and a bind takes one. Take them apart: 'a, b = …'`), not of a
tuple written out.

## Expect

- A compile error, refused where the call's form is, by the value's count: one message for a call
  and a tuple written out, in `front`.
- A bind typed as a Tuple's shape takes it whole, as it does a call's (unchanged), with a test.

## Closed (2026-12-29)

Merged into `a-place-for-one-value-takes-several-or-none`.
