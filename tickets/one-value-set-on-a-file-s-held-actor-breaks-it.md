---
created: 2026-12-28
---
# Fix: one value set on a file's held actor breaks it

Found in `codegen-s-refusals-are-the-front-end-s`'s review; the same on `main` (cbb4f96b7).

Problem:

```brevity
Box = (s Integer) -> *{
  v *Integer = s
  set = (n Integer) -> { v <- n }
  @v = { return v }
}
b = Box(0)
@go! = { b <- 7; return 1 }
@v = { return b.v() }
```

`go!` replies `re: 1`, then `v` replies `ex: { v: 'error' }`, on js and erlang; so does `b <- 7;
return b.v()` in one handler. Rust compiles it; not run there.

Expect: `re: 7`, as a local's (`b = Box(0); b <- 7; return b.v()` in a handler) and a pointer cell's
(`q *Box = Box(0)`) reply.

Several values on the same actor (`b <- 7, label: "x"`) reach its `set` on js and erlang today
(`rust-a-set-of-several-values-on-a-file-s-held-actor-has-no-dispatch`). Likely, not checked: the
one-value set is written as a cell's, over the actor the name holds, where it should be sent.
Whether a set is a write or a send is the front end's to say
(notes/codegen-decides-nothing-2026-12-22.md).

## Closed (2026-12-29)

Merged into `a-set-on-a-held-actor-or-an-outer-cell-is-lost`.
