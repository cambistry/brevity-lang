---
created: 2026-12-20
---
# Fix: rust: a typed `!` local's braced tail value doesn't build

Found working `a-local-function-written-as-an-expression-that-writes-needn-t-be-named-bang`
(2026-12-20), on `main` (c253f0f49).

```brevity
c *Integer = 0
put! = (x Integer) : Integer -> {
  c <- x
  return x
}
@h! = {
  g! = () : Integer -> { put!(1) }
  return g!()
}
```

Problem: rust fails codegen, "rust: a 'Reply' in a function called inline has no generation";
js and erlang compile. With `{ return put!(1) }` rust builds. A typed `!` function's last value
is its return (src/writer_body.js `settleDeclaredWriter`), but the local's tail is left as a value
the inlined call can't generate.

Expected: the tail value of a typed `!` local returns it on every target, as `return` does. A
runtime test on each.
