---
created: 2026-12-16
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
