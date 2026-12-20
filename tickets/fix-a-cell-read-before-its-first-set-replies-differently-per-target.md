---
created: 2026-12-20
---
# Fix: a cell read before its first set replies differently per target

Found probing `rust-a-class-s-cell-with-no-first-value-crashes-codegen` (2026-12-20), on `main`
(c9632018f) and that branch alike.

```brevity
n *Integer
@peek = { return n }
```

The same in a class (`Peek = () -> *{ n *Integer; @get = { return n } }`, read through an
instance).

Problem:

| target | reply to `peek` |
|---|---|
| js | `{ id, ty: 'Integer', to }`, no `re` |
| erlang | `{ id, re: null, ty: 'Integer', to }` |
| rust | `{ id, re: null, ty: 'Integer', to }` |

Each tags a value that isn't there `Integer` (notes/every-name-is-typed-2026-12-08.md), and js
and the others disagree on whether `re` is sent.

Expected: one answer on every target, with a runtime test on each.

Decide: what a cell declared with no first value holds before its first set, given
notes/nullable-reads-2026-12-04.md: a read typed `Integer?` (replied `re: null, ty: 'Integer?'`,
or as that note's nullable replies are), or a compile error for a read no set reaches, as
`a-split-declaration-skips-its-type-and-order-checks` asks of a plain name declared without a
value.
