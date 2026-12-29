---
created: 2026-12-28
---
# A `class::` read in a parent's code follows the running class: a test

From the review of `the-call-predicates-over-to-are-shared-by-every-target`, which fixed it
untested. notes/class-scope-and-inheritance-2026-11-16.md: "`T`'s code running for `U`
(`class::count` in `T`'s constructor, or an inherited block function) uses `U`'s", and "`class::`
follows the running class".

```brevity
@T = (seed Integer) -> *{
  @tProt = { return class::prot }
  @tCall = {
    x Integer = class::protFn()
    return x
  }
} ^ {
  prot *Integer = 2
  protFn = () -> 20
}
@U = @T ^ (seed Integer) -> *{
  super(seed)
} ^ {
  prot *Integer = 9
  protFn = () -> 90
}
```

On a `U` instance, `tProt` replies `9` and `tCall` `90` (on `main` before that ticket: `2` and
`20`, `T`'s); on a `T` instance, `2` and `20`.

Expect: a runtime test of both, on every target, beside `__tests__/classes/class_qualified.test.js`'s.
