---
created: 2026-12-29
---
# Fix: erlang: a call on or in an instance fails in three places

Problem: js and rust are right for each.

```brevity
Box = (n Integer) -> *{
  @who = { return "box" }
  @mkBox = { return Box(n + 1) }
}
@replied = { b = Box(1); c = b.mkBox(); return c.who() }          \ an error; expect "box"
```

```brevity
total *Integer = 0
helper = (n Integer) -> n + 1
@W = () -> *{
  k *Integer = 10
  @f = { return k }
  In = () -> *{
    @r = { return @f() + helper(1) }                              \ an error; expect 12
    @lam = {
      g = (x Integer) -> x + k + total + helper(x)
      return g(1)                                                 \ an error; expect 13
    }
    @wr! = {
      k <- k + 1
      total <- total + 2
      return k + total                                            \ an error; expect 13
    }
  }
  @inner = { return In() }
}
@nested = { w = @W(); i = w.inner(); return i.r() }
```

```brevity
@T = () -> *{} ^ { h = () -> 1 }
@U = @T ^ {
  @inLambda = {
    f = () -> { x Integer = 3; return x }
    y Integer = f()
    return y
  }
}
@block = { x Integer = @U.inLambda(); return x }                  \ never replies; expect 3
```

## Expect

1. **The instance a class's function replies can be called,** by `class(n + 1)` and from a subclass's
   instance too. A file function's was fixed by
   `erlang-and-rust-a-call-on-an-instance-a-function-replies-goes-to-null`.
2. **A nested class's instance reaches each actor enclosing it,** to call, read and write.
3. **A lambda called in a class block's function replies.** Its call probably sends to the block's own
   process and waits on it (a block's functions run in a context, `bv_ctx_self_send`).

Tests: a runtime test of each on every target, 1's beside `__tests__/self/class_inherited.test.js`.

## Merged from

- `erlang-a-call-on-an-instance-a-class-s-function-replies-errors`
- `erlang-a-nested-class-s-instance-can-t-reach-its-enclosing-actors`
- `fix-a-lambda-called-in-a-class-block-s-function-hangs-on-erlang`

Each holds its own history, probes and send-backs. What is listed above was rechecked on `main`
(6e6837d42, 2026-12-29), but where it says otherwise.
