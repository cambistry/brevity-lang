---
created: 2026-12-18
---
# A union arg to a builtin's typed param isn't refused

Found working `a-value-head-folded-into-a-clause-hides-the-clause-s-reply-type`; the same on
`main` (2bfac507).

```brevity
@size = (v Text | Integer) -> Text.size(v)
```

compiles; so do `Text.size(if (n == 0) "z" else n)` and `Text.size(f(n))` where `f` replies
`Text | Integer`. `Text.size(n)`, `n Integer`, is refused ("'Text.size' takes a Text, got an
Integer"). Run, `Text.size(f(0))` replies `ex: error` on js and erlang (even for `"z"`), and rust
`re: 1`, `Text.size(f(5))` rust `re: 0`.

Want: an arg whose type a builtin's param doesn't take whole (a union with a member it doesn't
take) refused as a lone wrong type is, "'Text.size' takes a Text, got Text | Integer", with a
compile-error test; a `Text` arg run on every target.
