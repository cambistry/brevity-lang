---
created: 2026-12-06
commit: https://github.com/cambistry/brevity-lang/compare/main...t/test-destructuring-a-type-value-by-spread-positional-named-and-mixed
---
# Test destructuring a type value by spread: positional, named and mixed

Follow-up to `a-type-value-destructures-only-by-spread` (accepted 2026-12-06): a type value
destructures only by `...`. Add tests, or find and name the existing ones, for destructuring a
type value:

- positional (`x, y, z = ...t` on `type T(Integer, Integer, Integer)`);
- named (`:a, :b = ...t` on a type with named fields);
- mixed (a type with positional and named fields, destructured by both);

each both inside a type definition (its own value, in its body or functions) and outside it
(file level, a function body), on js, erlang and rust. With each, the refusal without `...`.

Where tests exist (`__tests__/types/spread_reads.test.js`, `core_types/structure*.test.js`,
`__tests__/destructure/`), list them here and add only the missing cases.

## Done (2026-12-06)

Existing, in a function body (`__tests__/types/type_destructure.test.js`, "type destructure —
runtime"): positional (`x, y = ...p`, `(x, y)`, `x, ...`, `x, _`), named (`:x, :y`, `:x`,
`x: alias_x`, order-insensitive), mixed (`count, :label = ...m`), on every target; the refusal
without `...` for positional only. Also `types/spread_reads.test.js`,
`types/type_value_reads.test.js` (positional in an `as` function).

Added, same file: "type destructure — inside its type, and at file level" (each form in its
type's `as` function and at file level, renamed there; a mixed one from a cell in a handler),
and refusals for named, mixed, inside its type, a cell, and at file level.

They found, and the branch fixes: a file-level destructure took no spread and let a type value
through without one; the refusal never saw a cell's type (`:a, :b = pr` compiled anywhere);
erlang read a cell source of a typed destructure as an unbound variable.

Stacked on `a-destructure-at-file-level-binds-cells` (Review), itself on
`an-object-cell-or-param-destructures-on-erlang-and-rust`: accept those first, or all three.
