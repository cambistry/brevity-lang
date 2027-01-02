---
created: 2026-12-30
branch: t/fix-rust-repointing-a-class-s-union-cell-holding-an-actor-then-reading-it-doesn-t-build
---
# Fix: rust: repointing a class's union cell holding an actor, then reading it, doesn't build

From the review of `a-held-actor-isn-t-asked-for-the-type-wanted` (2026-12-30). On `main` (748ed2e87) and
`t/a-held-actor-is-reached-wherever-it-is-held` alike.

Problem:

```brevity
One = () -> *{
  as Text = () -> "one"
  as Integer = () -> 1
}
K = () -> *{
  u *One | Text = One()
  @written! = {
    *u <- "two"
    w Text = u
    return w
  }
}
k = K()
@written! = { return k.written!() }
```

```
→ { id: '1', op: 'written!', fr: 'c' }
js, erlang  ← { id: '1', re: 'two', ty: 'Text', to: 'c' }                 (the branch; on main js's $as went out, to: 'two')
rust        doesn't build: error[E0308]: mismatched types                 (main: E0425, E0308)
```

Expect: rust builds it and replies `'two'`, as js and erlang do.

Tests: a runtime test, every target, in `__tests__/types/held_actor_as.test.js`.
