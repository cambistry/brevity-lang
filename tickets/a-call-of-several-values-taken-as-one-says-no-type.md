---
created: 2026-12-09
---
# A call of several values taken as one says "no type"

Follow-up of `a-checked-in-matrix-of-reply-shapes-compiled-on-every-target`. Each of these is
refused, rightly (one value is asked for), but its message isn't its reason. On `main`:

```brevity
pair = () -> { return 1, 2 }
Box = *{ @pair = { return 1, 2 } }
b = Box()
@a = {
  v = pair()                        \ "'v' needs a type: nothing gives its value one"
  return v
}
@b = { return k: b.pair() }         \ "A reply's 'k' has no type"
@c = {
  w = () -> pair()
  return k: w()                     \ "A reply's 'k' has no type"
}
```

Expected, as `return k: pair()` says it: "'pair()' replies Integer, Integer, and this takes one
value" (`markCallValues`' `oneValue`, src/validate.js, which meets only an own call in a reply's
field or a typed bind; `typeUntypedBinds` refuses the untyped bind first). The matrix lists each
with today's message (`types/reply_shape_matrix.test.js`, `REFUSED`): change it there with the fix.
