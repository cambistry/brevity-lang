---
created: 2026-12-24
---
# A tuple is refused as a slot's value

notes/tuples-don-t-nest-2026-12-24.md. From the review of `the-lowered-tree-carries-each-slot-s-wire-tag`,
which depends on it.

A tuple's slot holds one value, never a tuple: a tuple written as a slot's value, positional or
named, or a name holding one, is a compile error, wherever a tuple is written (a reply, a call's
args, an `op`'s, a cell's set, a structuring):

```brevity
return (a: 3), 1
return 1, (a: 3)
return [1, 2], (a: 3)
return v: (a: 1, b: "x")
f(x: (head: 1, tail: 2))
...t = two()
return v: t
```

Only a tuple of one positional slot unpacks to its value: `((1), a: (3))` is `(1, a: 3)`.

## Want

- The refusal in the front end, one rule where a tuple is structured; its error names the slot.
- `front` tests: each form above refused; `(x)` unpacked; what stays (a whole reply, `f(t)`,
  `return ...t, z: 3`, a destructure, `h = (&f, &g)`, a term's value in a slot) compiling.
- Tests on `main` that write a tuple in a slot (`tuple_wire_tag`, `tuple_spread`, `object_names`,
  `structure`, the reply-shape rows, …) made refusals or rewritten without the nesting.
- Superseded by this and to close with it (the user's call): `a-tuple-in-a-reply-s-slot-goes-out-with-its-ty-bracketed`
  (refused now, not tagged); `a-tuple-written-out-of-several-values-bound-to-a-bind-of-one-is-refused`
  covers `x Anything = ((a: 1), 2)`, refused here as a nesting.
