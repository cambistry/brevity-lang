---
created: 2026-12-31
branch: t/fix-erlang-a-class-s-function-destructuring-a-file-level-tuple-binding-doesn-t-build
---
# Fix: erlang: a class's function destructuring a file-level tuple binding doesn't build

From the review of `a-file-binding-takes-its-value-s-type` (2026-12-31). On `main` (748ed2e87) and
`t/every-name-and-call-has-its-type-the-rest` alike.

Problem: a file binding of several values, destructured in a class's function, is an unbound variable in
the erlang module. In the file's own handler, right.

```brevity
dbl = (x Integer) -> x * 2
inc = (x Integer) -> x + 1
pairFile = (&dbl, &inc)
...nums = (1, 2)
K = () -> *{
  @pair = (n Integer) -> {
    a, b = pairFile
    return a(n) + b(n)
  }
  @sum = {
    a, b = nums
    return a + b
  }
}
kk = K()
@inClassPair = (n Integer) -> { return kk.pair(n) }
@inClassSum = { return kk.sum() }
@filePair = (n Integer) -> {
  a, b = pairFile
  return a(n) + b(n)
}
```

```
→ { id: '1', op: { inClassPair: 3 }, ty: 'Integer', fr: 'c' }
js, rust  ← { id: '1', re: 10, ty: 'Integer', to: 'c' }
erlang    doesn't build: variable 'PairFile' is unbound (and 'Nums', for @sum)
→ { id: '2', op: 'inClassSum', fr: 'c' }
js, rust  ← { id: '2', re: 3, ty: 'Integer', to: 'c' }
→ { id: '3', op: { filePair: 3 }, ty: 'Integer', fr: 'c' }
js, rust  ← { id: '3', re: 10, ty: 'Integer', to: 'c' }
```

Expect: erlang builds it, replying 10, 3 and 10, as js and rust do.

Tests: a runtime test, every target, in `__tests__/types/file_binding_type.test.js`.
