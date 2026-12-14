---
created: 2026-12-13
---
# A Float in a union slot is tagged Integer when it's whole

A reply of a value whose type is a union holding Integer and Float is tagged by its value, and a
Float that is a whole number is tagged `Integer`: on js, erlang and rust, `main` (de96646f) alike.

```brevity
@f = () -> {
  x Integer | Float = 1.0e0
  x
}
```

replies `re: 1, ty: 'Integer'`; it should be `ty: 'Float'`. Each target holds a Float apart from an
Integer (js a Number beside a BigInt, erlang a float beside an integer, rust `f64` beside `i64`), so
the tagger can tell them by the value's representation, not by whether it's whole.

Found in `typed-tree-one-assignability-function`: its test of `x Integer | Float = if (c) 1 else 2.5`
replies the right tags either way, so it can't show whether `1` was kept an Integer.
