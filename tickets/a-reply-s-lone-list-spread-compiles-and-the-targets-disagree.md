---
created: 2026-12-28
---
# Fix: a reply's lone List spread compiles, and the targets disagree

From `the-lowered-tree-carries-each-dynamic-arg-s-and-untagged-reply-s-wire-tag` (2026-12-28),
on `main` too.

Problem:

```brevity
@a = (xs List[Integer]) -> { return ...xs }
@c = (xs List[Integer]) -> { return 1, ...xs }   // refused: "'...xs' spreads a List, whose length is known only as it runs: a tuple spreads"
```

`@a` compiles on every target. Given `[1, 2]`, js and erlang reply an error and rust replies
`re: [1, 2], ty: ['Integer', 'Integer']`.

Expect: the lone spread is refused as `@c` is; the same rule covers it (a tuple spreads, a List
doesn't).

It is the last caller of erlang's `erlSlotTag` (src/codegen/erlang/statements.js `genTyBody`, a
spread of a name of a known type neither a Tuple nor dynamic, tagged by its type): with the form
refused, that branch and `erlSlotTag` go.

Tests: the compile error, beside `@c`'s.

## Closed (2026-12-29)

Merged into `a-place-for-one-value-takes-several-or-none`.
