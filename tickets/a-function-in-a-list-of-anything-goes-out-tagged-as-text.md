---
created: 2026-12-26
---
# Fix: A function in a `List[Anything]` goes out tagged as Text

Found working `a-collection-literal-of-mixed-elements-at-rest-needs-a-declared-type`.

Problem: on `main` (js; erlang and rust not checked):

```brevity
@mixed = (n Integer) -> {
  xs List[Anything] = [(x Integer) -> x * 2, n]
  return xs
}
```

replies `re: ['\\#<:lambda:@0>', 3], ty: ['%t', 'List', ['Text', 'Integer']]`. The same List bound
with no type (or with `List[(Integer) -> (Integer) | Integer]`) is tagged, rightly, `[['%f', …],
'Integer']`. The js codegen's `_bvTyOf(xs, [])` gets no element tags for a slot of `Anything`, so
the runtime reads the lambda's address as Text.

Expect: a value in a slot of `Anything` keeps the tag the compiler knows for it, as through an
`Anything` param (`values_describe_themselves.test.js`). Likely the lowered tree's slot tags
(`the-lowered-tree-carries-each-slot-s-wire-tag`), not a per-target patch.

## Closed (2026-12-29)

Merged into `a-dynamic-value-is-read-by-its-slot-s-type`.
