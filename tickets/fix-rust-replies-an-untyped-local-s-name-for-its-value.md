---
created: 2026-12-03
commit: https://github.com/cambistry/brevity-lang/commit/8378d0a36d88f587b43d26e1c61d7cc4a06de672
---
# Fix: rust replies an untyped local's name for its value

Found landing `a-loop-is-written-in-an-if-s-block`. On rust, `return :r` replies the text `"r"`
when `r` is an untyped bind of untyped values:

```brevity
@parts = (n Integer) -->
  a, :d = pair(n)
  r = a + d
  return :r
end@parts

pair = (n Integer) -->
  return n, d: 2
end#pair
```

`parts(4)` replies `(r: "r")` on rust; erlang replies `(r: 6)`. The generated reply is
`_re_map.insert("r".to_string(), bv_val("r"))`. `r__1` is a `Value` from `bv_dyn_arith`, so the
reply field reads a name with no Rust type, and falls back to the name as text.

Want: the reply carries `r`'s value on rust, with a test on all targets. Look for where a named
reply field reads a local, and for any other path that writes a name as a string literal.
