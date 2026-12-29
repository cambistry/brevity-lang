---
created: 2026-12-20
---
# Fix: A function value relayed to an actor received as an arg names the wrong actor

Follow-up of `erlang-a-function-value-from-further-up-relayed-to-an-actor-not-held-errors`
(2026-12-20), found probing it. On `main` (165220cf9) and that branch alike.

Problem:

```brevity
K = () -> *{
  @f = (f () -> (Integer)) -> { return f() }
}
k = K()
Bx = () -> *{
  @relay = (f () -> (Integer)) -> { return k.f(f) }
  @given = (c K, f () -> (Integer)) -> { return c.f(f) }
}
bx = Bx()
@relay = { return bx.relay(() -> 9) }
@given = { return bx.given(k, () -> 14) }
```

`given`, run first, replies `9` on js and erlang (`relay`'s lambda); rust replies `14`, rightly.

The file's lambda reaches `bx` as `#<..:given:@0>`. Passing it to `c` (`k`, held by the file),
`bx` writes it down a level as for an instance it holds (`#_downArgs`, `bv_fn_down_`):
`#<..:..:given:@0>`, which the file resolves by its last token, `@0`, `relay`'s. That branch writes
it as `k` sees it when `k` was read from up the chain (`#outerRead`, `bv_outer_get_`, marking the
actor with how many actors up its holder is). An actor received as an arg carries no such mark, and
no instance knows its holder, so it goes down a level. After an outer read of `k`, `given` replies
`14`: the mark is on `k`.

Expect: `given` replies `14`, `ty: 'Integer'` on every target, run first, in
`__tests__/functions/function_value_relayed_aside.test.js`; likewise a class's own function value
given to an actor received as an arg
(`a-class-s-function-value-given-to-an-instance-it-doesn-t-hold-errors` roots it by the receiver's
declaring actor, `_enclosing`).

## Closed (2026-12-29)

Right on `main` (65bd5e8d3). `given`, run first, replies `14` and `relay` `9` on js, erlang and rust; a class's own function value given to an actor received as an arg is reached too.
