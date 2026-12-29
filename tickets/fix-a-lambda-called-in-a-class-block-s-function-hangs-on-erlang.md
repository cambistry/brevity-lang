---
created: 2026-12-28
---
# Fix: a lambda called in a class block's function hangs on erlang

Problem: on erlang, a handler of a class block that calls a lambda local never replies: the
harness times out ("no reply of actor i1 within 60 s"). js and rust reply. The same on `main`
(2b2ed6dd0), whatever the lambda's body:

```brevity
@T = () -> *{} ^ {
  h = () -> 1
}
@U = @T ^ {
  @inLambda = {
    f = () -> { x Integer = 3; return x }
    y Integer = f()
    return y
  }
}
@lam = { x Integer = @U.inLambda(); return x }
```

`lam` replies `3` on js and rust; on erlang, nothing. With a base layer's call, an inherited one or
an inherited cell in the lambda's body (`base::g() + g() + total`), js and rust reply right too.

Expect: erlang replies as js and rust do. Probably the lambda's call runs a self send that waits on
the block's own process (a class block's functions run in a context, `bv_ctx_self_send`): check how
a lambda local is called in a block.

Met in the self-review of `the-call-predicates-over-to-are-shared-by-every-target`.

## Closed (2026-12-29)

Merged into `erlang-a-call-on-or-in-an-instance-fails-in-three-places`.
