---
created: 2026-11-29
---
# Review: a type's `update` shapes

From `a-type-s-update-entry-gives-its-cells-the-update-operator` (decision 7, 2026-11-29).

Today: a type has one `update` for now, declared or free (its named fields merged).

Decide: (once it's in use)

- several `update`s on one type, chosen by their args (overloading a type's entries is
  `an-entry-of-a-type-s-block-is-overloaded-with-append`);
- whether a declared `update` replaces the free field merge or sits beside it;
- an `update` on a view's part type versus one on the view itself, in a chain;
- what a type with positional fields gets for free, if anything (`what a positional field is
  named` is open in the chain notes).
