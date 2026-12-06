---
created: 2026-12-06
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
