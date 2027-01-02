---
created: 2026-12-30
branch: t/fix-rust-an-actor-cell-in-a-class-s-function-narrowed-to-its-class-doesn-t-build
---
# Fix: rust: an `Actor` cell in a class's function, narrowed to its class, doesn't build

From the review of `a-held-actor-isn-t-asked-for-the-type-wanted` (2026-12-30): its fix holds a body's
wider-typed cell as an instance (`holdsInstance`), in a handler's body and a lambda; in a class's function,
rust doesn't build. On `main` (748ed2e87) and `t/a-held-actor-is-reached-wherever-it-is-held` alike.

Problem:

```brevity
@Base = (n Integer) -> *{
  @get = () -> { return n }
}
H = () -> *{
  @go = {
    c *Actor = @Base(7)
    b @Base = c
    return b.get()
  }
}
@narrowedClass = { return H().go() }
```

```
→ { id: '1', op: 'narrowedClass', fr: 'c' }
js, erlang  ← { id: '1', re: 7, ty: 'Integer', to: 'c' }                   (the branch; main js: ex)
rust        doesn't build: error[E0599]: no method named `bv_cells_save` found for mutable reference `&mut Actor`
```

Expect: rust builds it and replies 7.

Tests: a runtime test, every target, in `__tests__/types/held_actor_as.test.js`, beside `narrowedLocal`.
