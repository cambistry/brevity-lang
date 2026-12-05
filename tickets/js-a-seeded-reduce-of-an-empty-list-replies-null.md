---
created: 2026-12-04
commit: https://github.com/cambistry/brevity-lang/commit/d90e1afd6af552eaebb3d52e848e04afe3afcb30
---
# Fix: js, a seeded reduce of an empty list replies null

```brevity
@f = () -> {
  xs List[Integer] = []
  s Integer | null = List.sum(xs)
  r Integer | null = reduce(5, xs) (a Integer, x Integer) -> a + x
  return (s, r)
}
```

erlang and rust reply `[0, 5]`; js replies `[null, null]`. `_List.foldAsync`
(src/codegen/javascript/preambles.js) returns null for an empty list before it looks at the
initial value; it should return the initial value (null when there is none, as
`__tests__/keywords/reduce.md` says: only a reduce with no initial value gives null for an empty
list). A typed `Integer` bind of it then holds null.

Found on `a-range-of-integers-to-iterate`: the bv board's `sum` helper (kanban/bv/__main__.bv)
as `List.sum` broke the board's view tests, an empty slice summing to null. Once fixed, the
helper can go for `List.sum`.

Also: `__tests__/keywords/reduce.md`'s trailing-block form,
`reduce(1, nums) (acc Integer, item Integer) { acc * item }`, doesn't parse ("Expected '->'
or '-->' after the params"); the form is `(acc Integer, item Integer) -> acc * item`.
