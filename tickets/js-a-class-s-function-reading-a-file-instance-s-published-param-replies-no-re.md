---
created: 2026-12-18
---
# Js: a class's function reading a file instance's published param replies no `re`

Found reviewing `rust-an-if-of-an-instance-s-field-and-a-literal-doesn-t-build` (2026-12-18). On
`main` (2bfac507):

```brevity
Box = *(start Integer, @label: Text = "y") -> {
  @n *Integer = start
}
b = Box(1)
C = *() -->
  @plain = (c Boolean) -> b.label
  @pick = (c Boolean) -> if (c) b.label else "z"
end C
@viaPlain = (c Boolean) -> {
  return C().plain(c)
}
@viaPick = (c Boolean) -> {
  return C().pick(c)
}
```

Js replies `{ id, ty: 'Text', to: 'c' }` with no `re` for `viaPlain` and for `viaPick` sent `true`
(`viaPick` sent `false` replies `"z"`). Erlang and rust reply `"y"`.

## Want

- A class's function reading a file-level instance's published param replies its value on every
  target: bare, in an `if`, named.
- A runtime test, every target.
