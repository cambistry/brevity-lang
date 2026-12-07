---
created: 2026-12-07
---
# Consider a List spreading into parens

From `a-spread-of-a-non-collection-is-a-compile-error` (the user, 2026-12-07): a List's spread into
parens (`(...xs, z: 3)`) is a compile error for now. Consider what supporting it would mean.

- notes/tuple-is-a-form-2026-12-07.md says "there is no open-shape type": a shape is unknown only
  in a rest param (`(...args)`) and a local bound from it. A List's spread would be a second: as
  many positionals as `xs` has elements, known only at runtime.
- A merge with a List part has no shape at compile time (`mergedShape`, src/as_check.js), so it
  can't compile to slots (`a-merge-of-known-shapes-compiles-to-slots`), and its wire tags come
  from the value.
- Alternatives for taking a List's elements out: `a, b = xs` compiles, but `a` and `b` don't take
  the element's type (`return a + b` asks for one); a typed destructure of a List would.

Decide: allowed (and where the open shape may flow), or a compile error for good.
