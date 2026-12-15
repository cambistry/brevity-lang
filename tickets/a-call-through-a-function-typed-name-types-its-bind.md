---
created: 2026-12-08
---
# A call through a function-typed name types its bind

Found working `a-lambda-s-param-typing-is-one-path`. An untyped bind of a call through a param of
a function type is refused, and so is one of a call of a function replying a name it bound:

```
apply = (n Integer, f (Integer) -> (Integer)) -> {
  y = f(n)          \ 'y' needs a type: nothing gives its value one
  return y
}
@a = (n: Integer) -> {
  r = apply(n, (x) -> x * 3)   \ 'r' needs a type, with 'y Integer' written above too
  return r
}
```

`valueTypeOf` (src/validate.js) has no case for a callee of a function type (its signature's one
reply), and `repliedTypes` puts no name the body binds in scope for the replies after it. Both
are easy on the validate side (tried), but then codegen doesn't carry the bind's type: the reply
goes out with no `ty` (js), as data types a call replies are the call-typing passes'
(src/call_types.js). So the fix is there too, on every target.

## Rechecked 2026-12-15

Fixed on `main` (7be6f761): its repro gives the wanted result on js, erlang and rust. No test in the suite covers it in full. Covered: an untyped bind of a call through a function-typed param with no args (`lambda_value.test.js:115`, `re: 2`). Wants: the ticket's param with one arg; a caller's untyped bind (`r = apply(…)`) of a function replying an untyped name it bound (`y = f(n); return y`).

What remains is test-only. `run-the-reply-shape-report-s-programs-in-the-suite` would cover most of it.
