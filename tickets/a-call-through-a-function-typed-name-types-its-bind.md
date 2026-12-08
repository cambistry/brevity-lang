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
