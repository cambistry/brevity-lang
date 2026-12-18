---
created: 2026-12-16
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-local-overload-called-as-the-reply-replies-ty-f
---
# A local overload called as the reply replies `ty: 'f'`

```brevity
@localEmpty = (k Integer) -> {
  f = Function()          \ or f = ()
  f << (n Integer) -> n + 1
  return f(k)
}
```

`localEmpty(4)` replies `re: 5, ty: 'f'` on js and erlang: the reply's type is the local's name,
not `Integer`. Found probing `overloads-are-tuples-a-the-paren-syntax`; `main` does the same.

## Done

On `t/a-local-overload-called-as-the-reply-replies-ty-f`: a test-only branch.

- `main` (2bfac507) replies `re: 5, ty: 'Integer'` on js, erlang and rust, both spellings: fixed
  since it was filed (the call is typed by its clause, `__clauses0`, as `Integer`). Nothing
  tested this shape, so it's tested now, on every target: `functions/overload.test.js`, a lambda
  empty overload's call as the reply, `f = Function()` and `f = ()`.

### Probed

On `main` (2bfac507), which the branch adds only a test to; js, erlang, rust built and run:

| Shape | Reply, every target |
|---|---|
| `f = Function()`, `f << (n Integer) -> n + 1`, `return f(k)` (the ticket's) | `re: 5, ty: 'Integer'` |
| the same, `f = ()` | the same |
| `f(k)` as the body's value (no `return`) | the same |
| in a private function, its call replied | `re: 12, ty: 'Integer'` |
| in a class's function, `Bx().run(k)` | `re: 3, ty: 'Integer'` |
