---
created: 2026-12-26
---
# `Anything` should exclude null, and `Anything?` admit it

notes/map-and-collection-literals-2026-12-26.md, "How a collection literal is typed" (the user's
lean, 2026-12-26).

Today: `Anything` includes null: `x Anything = null` compiles, and `x Anything?` compiles too,
meaning the same.

Want:
- `Anything` holds any value but null; `Anything?` holds null as well. `x Anything = null` is
  refused, as `x Integer = null` is.
- Every `Anything` on `main` that can hold null (a slot, a param, a rest param's element, a
  runtime's or a document's `Anything`) found, and made `Anything?` where it must hold null.
- The wire: `ty` for an `Anything?` slot as for any `T?`.
- `front` tests: null refused into `Anything`, taken into `Anything?`; a read of an `Anything?`
  used through `as`.
