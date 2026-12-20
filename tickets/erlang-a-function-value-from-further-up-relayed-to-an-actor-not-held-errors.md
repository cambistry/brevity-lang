---
created: 2026-12-20
commit: https://github.com/cambistry/brevity-lang/compare/main...t/erlang-a-function-value-from-further-up-relayed-to-an-actor-not-held-errors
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

## Done

js had it too: `relay` replied `9` by accident. `k` got `#<..:..:relay:@0>`, which the file
resolves by its last token, `@0`, `relay`'s lambda; `named` below replied `9` for its own `10`.

- js (`classes.js`): `#outerRead` notes an actor it reads with how many actors up its holder is
  (`#_aside`); `#_down` / `#_downArgs` take the receiver, and a value from further up (`#<..:…>`)
  to a noted actor sheds that many levels, one fewer (`#_fnUp`), instead of gaining one.
- erlang (`preambles.js`): the same, `bv_outer_get_` noting the pid (`bv_aside_note_`), and
  `bv_launch_`, `bv_inst_call_` and `bv_child_call_` writing args by `bv_fn_to_`
  (`bv_fn_aside_`, else `bv_fn_down_` as before).
- Test `__tests__/functions/function_value_relayed_aside.test.js`, every target.

### Probed

Run on js, erlang and rust, each step alone ("fails": the step didn't pass, its reply not read), `main` (origin/main 165220cf9) beside the branch.

| shape, the file's lambda to `bx`, passed on to `k` | main js | main erlang | main rust | branch js / erlang / rust |
|---|---|---|---|---|
| `k.f(f)` (the ticket's) | `9` (by its last token) | `ex: error` (the ticket's run) | `9` | `9` |
| given by name, `k.byName(by: f)` | `9`, wrong | fails | `10` | `10` |
| from two levels down (`In` in `Bx`, `k` two up) | fails | fails | `11` | `11` |
| through a private function's param, `via(k, &f)` | fails | fails | `13` | `13` |
| a local named function `&g` | fails | fails | `12` | `12` |
| `k` received as an arg, `bx.given(k, …)`, run first | fails | fails | `14` | js `9`, erlang fails; rust `14` |
| regression: `lambda_value.test.js`, `function_value_to_an_instance_not_held` (scratch copy) | | | | pass |

The `given` row is filed as `a-function-value-relayed-to-an-actor-received-as-an-arg-names-the-wrong-actor`
(To Do): an actor received as an arg carries no mark of its holder. Not probed: a value kept in a
cell of `k` and called later.
