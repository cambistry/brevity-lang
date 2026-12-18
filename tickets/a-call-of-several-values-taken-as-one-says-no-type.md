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

## Blocked

**Question:** close it? Nothing is left to change on `main` 2bfac507.

- `@b` (`k: b.pair()`) and `@c` (`k: w()`) are refused with "'…' replies Integer, Integer, and
  this takes one value", in `types/reply_shape_matrix.test.js` (`REFUSED`, the `named` form),
  on every project that runs it.
- `@a` (`v = pair()`) says "'v' needs a type". That is the message the user's note settles:
  `notes/a-tuple-shape-types-only-a-function-2026-12-16.md`, "A bind takes one value: `x = two()`
  fails ("'x' needs a type"); several values are taken apart, `a, b = two()`". The matrix expects
  it (`REFUSED`, the `bound` form).
- "No test covers it at run time": each is a compile error, so there is no run time; the matrix
  checks each refusal on js, erlang, rust and browser.

Options: (a) Done as it stands on `main` (leaning); (b) a different message for `v = pair()`,
such as "'pair()' replies Integer, Integer, and a bind takes one value; take them apart:
`a, b = pair()`", against the note's wording. No branch work.
