---
created: 2026-12-20
---
# erlang: a function value from further up, relayed to an actor not held, errors

Found working `a-class-s-function-value-given-to-an-instance-it-doesn-t-hold-errors`
(2026-12-20), on `main` (165220cf9) and that branch alike.

```brevity
K = () -> *{
  @f = (f () -> (Integer)) -> { return f() }
}
k = K()
Bx = () -> *{
  @relay = (f () -> (Integer)) -> { return k.f(f) }
}
bx = Bx()
@relay = { return bx.relay(() -> 9) }
```

`relay` replies `9` on js and rust; erlang replies `ex: { relay: 'error' }`.

The file's lambda reaches `bx` as `#<..:@0>`. `bx` passes it to `k`, the file's, through
`bv_child_call_`, whose `bv_fn_down_` writes another `..` (`#<..:..:@0>`), as for an instance `bx`
holds. `k`'s `..` is the file, so the address names an actor above it. To an actor that isn't
ours, a value from further up goes as that actor sees it: here `#<..:@0>`, or rooted at the file
(`#<:@0>`).

Want: `relay` replies `9`, `ty: 'Integer'` on every target, a test beside
`__tests__/functions/function_value_to_an_instance_not_held.test.js`.
