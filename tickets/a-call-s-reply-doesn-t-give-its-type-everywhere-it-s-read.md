---
created: 2026-12-29
---
# Fix: a call's reply doesn't give its type everywhere it's read

A call's reply is its type wherever the call or its bind is read (notes/every-name-is-typed-2026-12-08.md).
The typer misses four places.

Problem: the call is typed `Anything`, so what's wrong with it compiles.

```brevity
Counter = (n Integer) -> *{ @get = () -> value: n }
mk = () -> Counter(10)
fb = mk()
fc = Counter(3)
@made = { :value Text = fb.get(); return value }     \ compiles; fc's is refused, "it can return Integer there"
@alone = { fb.get() }                                \ compiles; fc's is refused, its reply standing without '...'
```

Problem: each of these is refused, and should compile.

```brevity
sq = (x Integer) -> x * x
r = sq(1)
@arith = { return r + 1 }        \ "Reply/return expression requires a type annotation"; fine off a local r

n *Integer = 0
each. = (k Integer) -> {
  if (k > 0) {
    n <- n + k
    each(k - 1)...               \ "No type for this Identifier": a silent function firing itself
  }
}

\ in __tests__/classes/layers_remote.test.js's child, U's parent T from `use`, its document typing `n`
@param = { u = @U(5); x = u.n(); return x }     \ "'x' needs a type"; `x Integer = u.n()` compiles
```

## Expect

1. **A file-level name bound to an instance a function makes** has its calls typed by their replies, as a
   local's and a construction's are. `fieldsOf` (src/call_types.js) gives no forward fields for a lone
   `Anything` because of this gap (`@fileNamed`, `__tests__/types/value_types.test.js`): once typed, that
   exclusion goes.
2. **A file-level bind of a call** is typed where arithmetic reads it (`checkReplyAnnotations`,
   src/validate.js, finds `expr.ty` undefined).
3. **A class's call answered by its remote parent** carries its document's reply type to an untyped bind.
4. **A silent function may fire itself.** Its own type is likely unsettled while its body is typed.

Tests: a `front` test of each type, file-level and local alike for 1; a runtime test of 2
(beside `__tests__/operators/file_level_rebind.test.js`) and 4 on every target.

## Merged from

- `a-file-level-instance-made-by-a-function-types-its-calls-anything`
- `a-file-level-call-bind-read-in-arithmetic-is-untyped`
- `a-remote-class-s-param-read-gives-no-type-to-an-untyped-bind`
- `a-silent-function-firing-itself-has-no-type`

Each holds its own history, probes and send-backs. What is listed above was rechecked on `main`
(22b94877c, 2026-12-29).
