---
created: 2026-12-27
---
# Fix: Erlang: a nested class's instance can't reach its enclosing actors

Found probing `the-js-codegen-sends-every-call-by-its-to` (2026-12-27); `main` alike.

Problem: on erlang, an instance of a class declared inside a public class's instance, called from
the file, replies `{ <op>: error }` when it calls or writes out to an actor enclosing it. js answers
each.

```brevity
total *Integer = 0
helper = (n Integer) -> n + 1
@W = () -> *{
  k *Integer = 10
  @f = { return k }
  In = () -> *{
    @r = { return @f() + helper(1) }               \ js 12; erlang error
    @lam = {
      g = (x Integer) -> x + k + total + helper(x)
      return g(1)                                  \ js 13; erlang error
    }
    @wr! = {
      k <- k + 1
      total <- total + 2
      return k + total                             \ js 13; erlang error
    }
  }
  @inner = { return In() }
}
@viaR = {
  w = @W()
  i = w.inner()
  return i.r()
}
```

`w.f()` (the public class's own function) answers on both.

Expect: each of `In`'s calls, reads and writes out answers on erlang as on js, with a runtime test
of them on every target.

## Closed (2026-12-29)

Merged into `erlang-a-call-on-or-in-an-instance-fails-in-three-places`.
