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

## Rechecked 2026-12-15

Fixed on `main` (7be6f761): its repro gives the wanted result on js, erlang and rust. No test in the suite covers it at run time; `@b` (`k: b.pair()`) and `@c` (`k: w()`) are refused with "'…' replies Integer, Integer, and this takes one value", covered at compile level by `reply_shape_matrix.test.js` (rows 153, 155 of `reply_shapes.js`). `@a` (`v = pair()`, an untyped bind) still says "'v' needs a type: nothing gives its value one", which the matrix's `bound` row expects: whether that is the wanted error is the user's call.

What remains is test-only. `run-the-reply-shape-report-s-programs-in-the-suite` would cover most of it.

## Decision (the user, 2026-12-18)

An untyped bind of a call of several values (`v = pair()`) is refused by its arity, not as a name
with no type: the message says the call replies several values and a bind takes one, and how to
take them apart (`a, b = pair()`). "Write it: 'v T = …'" goes: a typed bind of it is refused too.
