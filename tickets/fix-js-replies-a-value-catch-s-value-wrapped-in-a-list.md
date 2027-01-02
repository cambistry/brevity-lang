---
created: 2026-12-29
branch: t/fix-js-replies-a-value-catch-s-value-wrapped-in-a-list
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

## Narrowed (2026-12-29)

It is a local lambda's call taken whole as a value, not the `catch`: `n <- g(m)` with
`g = (j Integer) -> j + 100` writes `[103]` on js with no `catch`; on erlang, `r + n` with `r` the
`catch`'s value fails as it runs ("error"), as does the value of `catch #a { h = …; if (m > 9) #a(h(1)); h(m) }`
used in an operand; bound first (`x = h(m)`) each is right. A body's bind wraps the call in
`BvObject.one`; the `catch`'s value and the write don't. It is
`a-call-isn-t-its-value-as-an-arg-an-operand-or-a-branch`'s (a child of
`a-call-used-as-a-value-is-its-one-value`), and could merge there.

