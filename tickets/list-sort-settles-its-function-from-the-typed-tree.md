---
created: 2026-12-21
---
# `List.sort` settles its function from the typed tree

Follow-up of `list-sort-given-a-name-that-isn-t-a-function-compiles` (its review, 2026-12-21).

The parser (`settleSortFunctions`) tells a key from a comparator by the params of the function a
name holds, known only where a function type is written or the value is one it reads: a lambda,
a reference, another name, a call of a function whose reply type is written. Two shapes whose
function type is inferred are refused on that branch:

```brevity
larger = (a Integer, b Integer) -> a > b
mk = () -> &larger
@g = {
  h = mk()
  return List.sort([2, 1], &h)
}
@m = (xs List[(Integer, Integer) -> (Boolean)]) -> List.map(xs, (f) -> List.sort([2, 1], &f))
```

"'h' has no function type written, so 'List.sort' can't tell a key from a comparator", the same
for `f`. Want: a name's function type, written or inferred, settles the sort (from
`src/typing.js`'s types), both shapes compiling and sorting on every target; a runtime test beside
`__tests__/core_types/list_sort.test.js`.

**Folded into `list-sort-given-a-name-that-isn-t-a-function-compiles`** (its review, 2026-12-22): settled there, from the typed tree.
