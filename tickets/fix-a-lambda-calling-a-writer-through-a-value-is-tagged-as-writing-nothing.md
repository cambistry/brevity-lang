---
created: 2026-12-31
after: a-local-named-function-s-type-settles-its-writes
---
# Fix: a lambda calling a writer through a value is tagged as writing nothing

From the review of `a-local-named-function-s-type-settles-its-writes` (2026-12-31). That child settles a
lambda's `writes` from effects' claim (`lambdaClaim`, src/effects.js); for a call through a function
value, effects claims `false`. On `main` (748ed2e87) the tag had no `writes`; on
`t/every-name-and-call-has-its-type-the-rest`, `writes: false`. Every target.

Problem:

```brevity
Box = () -> *{
  c *Integer = 0
  inc! = () -> { c <- c + 1 }
  @direct! = { return () -> { inc!() } }
  @viaVal! = {
    f = &inc!
    return () -> { f() }
  }
  @viaTyped! = {
    f () => () = &inc!
    return () -> { f() }
  }
}
b = Box()
@direct! = { return b.direct!() }
@viaVal! = { return b.viaVal!() }
@viaTyped! = { return b.viaTyped!() }
```

```
→ { id: '1', op: 'direct!', fr: 'c' }
← { id: '1', re: '#<:~Box:1:direct!:@0>', ty: ['%f', { re: ['Actor'], writes: true }], to: 'c' }       right
→ { id: '2', op: 'viaVal!', fr: 'c' }
← { id: '2', re: '#<:~Box:1:viaVal!:@0:1>', ty: ['%f', { re: ['Actor'], writes: false }], to: 'c' }
→ { id: '3', op: 'viaTyped!', fr: 'c' }
← { id: '3', re: '#<:~Box:1:viaTyped!:@0:1>', ty: ['%f', { re: [], writes: false }], to: 'c' }
```

Expect: a lambda whose body calls a writing function value (one typed `=>`, or bound to `&inc!`) writes:
`viaVal!` and `viaTyped!` reply `writes: true`, on every target, decided in the front end (effects' claim).

Tests: a runtime test, every target, in `__tests__/functions/function_value_writes.test.js`.

## Waits on `a-local-named-function-s-type-settles-its-writes`

On `main` no lambda's tag carries `writes` (`direct!` replies `['%f', { re: [':~Box'] }]`): the tag
the ticket reads is that child's, accepted on `t/every-name-and-call-has-its-type-the-rest`, not
landed. Tried on `main` (2027-01-01), for when it has: in src/effects.js, an `Assign` of a `FnRef`
that `refWrites`, or typed `=>`, adds its name to `scope.writingParams` (and any other bind of the
name drops it), so `call` reports a write for `f()`; the `Function` case gives the lambda its own
copy, its params shadowing and its `=>` params added (`writingParamsOf(node)`).
