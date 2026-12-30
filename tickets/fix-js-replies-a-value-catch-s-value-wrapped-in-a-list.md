---
created: 2026-12-29
---
# Fix: js replies a value catch's value wrapped in a list

Problem:

```brevity
@val = (m Integer) -> {
  r Integer = catch #a {
    h = (j Integer) -> j * 10
    if (m > 9) #a(h(1))
    h(m)
  }
  return r
}
```

`val(3)` replies `re: [30], ty: 'Integer'` on js, on `main` (a2e511fa6) and on
`t/a-body-ends-alike-on-every-target`; erlang and rust reply `re: 30`. A reply of one value is
never bracketed (notes/wire-op-args-bracketed-re-collapsed-2026-12-11.md). Found reviewing
`fix-a-catch-s-body-has-less-code-than-a-body-on-every-target`; not narrowed (the lambda, the
value exit, or the bound `catch`).

Expect: `re: 30, ty: 'Integer'` on every target, and `re: 10` for `val(10)`. A runtime test of it,
every target.
