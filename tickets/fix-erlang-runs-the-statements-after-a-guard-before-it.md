---
created: 2026-12-29
---
# Fix: erlang runs the statements after a guard before it

Found readying `retire-the-reply-shape-matrix-for-targeted-tests` (2026-12-29), whose runtime case
for the harvested read "a recursive local function replying several values" hangs on erlang. The
same on `main` (5af0c8b46).

Problem: in a handler or a lambda, a guard (`if c { return … }`) that isn't the body's first
statement has the statements after it emitted before its `case`. They run whether or not the guard
returns: a writer writes, and a recursive call guarded by it never ends.

```brevity
count *Integer = 0
two! = () -> {
  count <- count + 1
  return 1, 2
}
@g! = (k Integer) -> {
  if k <= 1 { return 0 }
  a, b = two!()
  return a + b
}
@c = { return count }
```

`@g!(1)` then `@c`: js replies `0`, then `0`. Erlang's `pub_g__w_0` binds
`{Tmp_2_pos, Tmp_2_named} = … self_send(<<"~two!">>, …)` before `case is_truthy((K__1 =< 1))`,
so `count` is `1`. The lowered tree has the guard first. src/codegen/erlang/program.js keeps the
locals inside the guard's `false` branch only when the guard is `body[0]` (`hasLeadingGuard`); a
param's bind before it (`Assign k`) is enough to lose it. A lambda's body (the `h!:f!` arm) the same.

```brevity
@span = (n Integer) -> {
  span = (k Integer) -> {
    if k <= 1 { return (1, 1) }
    lo, hi = span(k - 1)
    return (lo, hi + k)
  }
  x, y = span(n)
  return (x, y)
}
```

`op: { span: 4 }`: js replies `re: [1, 10], ty: ['Integer', 'Integer']`; erlang never replies.

Expect: each statement runs after the guards before it, in a handler, a private function, a class's
function and a lambda; several guards in turn, each's rest inside its `false` branch. The runtime
cases above on every target: `retire-the-reply-shape-matrix-for-targeted-tests`'s
`__tests__/types/reply_harvested_reads.test.js` holds `@span`'s, and a test beside the guard tests
the writer's.
