---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/15d85891e57fc0073ddb78a62acfd7c73a8924d8
---
# Fix: `List.find` over a List of a type replies mistagged

Found building the real board (`kanban/bv/tickets.bv`, `@find`). The element `List.find` gives,
replied directly, is tagged wrongly, differently per target:

```brevity
type T(a: Text)
xs *List[T] = [T(a: "x")]
@find = (k Text) -> List.find(xs) (t) { t.a == k }
```

- js, rust: `re: [[{ a: 'x' }]], ty: [['Object']]` (a tag that's a list);
- erlang: `re: [{ __type: ':T', a: 'x' }], ty: [':T']` (the right tag, the runtime's form).

Want `re: [[{ a: 'x' }]], ty: [':T']` on every target (`null`, tagged `null`, when nothing
matches). Bound typed first (`t T | null = List.find(…)`) it replies right; the board does that.
