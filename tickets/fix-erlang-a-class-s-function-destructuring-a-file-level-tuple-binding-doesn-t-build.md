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

## Done

- **Cause:** src/codegen/erlang/statements.js's destructure took an `Identifier` source not among the actor's own cells for a local (`isLocal`), and read it as a variable. In a class, the file's `pairFile` and `nums` are neither: the front end gives them an enclosing actor's address (`to: { kind: 'static', up: 1 }`, src/call_to.js), which a plain bind of them reads by message (`bv_outer_get_`).
- **Fix:** a source with an address (`to`, in the tree's contract; `outer` isn't) isn't local; it goes through `genExpr`, as the general source does. One condition; js and rust already read it so.
- **Test:** the ticket's script as a second describe in `__tests__/destructure/file_level.test.js`, a case a step: `__tests__/types/file_binding_type.test.js`, which the ticket names, is on `t/every-name-and-call-has-its-type-the-rest`, not `main`, and a file of that name here would conflict with it. 24 pass on js, erlang, rust and browser, shuffled; erlang `destructure|outer` 145.

### Probed (main | branch)

| step | target | main | branch |
|---|---|---|---|
| `inClassPair(3)`, `inClassSum`, `filePair(3)` | erlang | doesn't build (`Compile failed`) | `10`, `3`, `10` |
| the same | js | `10`, `3`, `10` (the ticket's) | `10`, `3`, `10` |
