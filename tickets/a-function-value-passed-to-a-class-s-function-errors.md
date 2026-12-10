---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-function-value-passed-to-a-class-s-function-errors
---
# A function value passed to a class's function errors

Found by `the-reply-shape-matrix-builds-through-each-target-s-compiler` (2026-12-09), which builds and runs each reply shape on every target and waits on this. On `main` 0488280b.

```brevity
K = *{
  @f = (f () -> (Integer)) -> { return f() }
}
k = K()
@r = { return k.f(() -> 1) }
```

`r` replies `ex: { r: 'error' }` on js and erlang (rust's build fails for other reasons, so
unknown there); it should reply `1`. The same function as the actor's own (`@f` or `f`, called
`@f(() -> 1)`) replies `1` everywhere. Each form of the reply (bare, named, the whole value, bound,
typed) fails alike. A test on every target.

## Decision (2026-12-09, the user's)

A lambda passed into an instance is translated where it crosses in, as a value leaving an actor
is: from the instance, its actor's `#<:r:@0>` is `#<..:r:@0>`, `..` naming the actor around it,
and a call through it goes up the chain. One `..` a level: passed on to the instance's own
instance it's `#<..:..:r:@0>`. It adds the perspective notes/lambda-address-2026-11-30.md lacks;
the alternatives (an instance sending any address it doesn't answer up its chain; every address
relative to the file actor) were declined.

Why it errors: `k.f(() -> 1)` passes the lambda's value, its address relative to the file actor,
`#<:r:@0>` (notes/lambda-address-2026-11-30.md). The instance (`K`, its own actor) calls it
through its own dispatch (js `#_selfRead`/`#selfSend`; erlang the same), where `:r:@0` names no
arm, and errors. The note's table gives an instance's lambda as seen from its actor
(`#<:~Box:1:make:@0>`), but not the reverse: an actor's lambda as seen from an instance it built.
No test runs a lambda passed to an instance or a held actor (`functions/bang.test.js` only
compiles `c.give!(() -> …)`). An instance holds `#_at` (its address under its actor) and
`#_encl` (its enclosing actor) on js.

## Done

On `t/a-function-value-passed-to-a-class-s-function-errors`. The decision is in
notes/lambda-address-from-an-instance-2026-12-09.md, with what it leaves open.

- js (src/codegen/javascript/classes.js): `#_down` writes our lambdas (by our arm table), and a
  `..` one passed on, into the args of a call on a held instance (`#childSend`, `#childFire`,
  `#_childRead`). `#selfSend` sends a `#<..:…>` value up: `receive` passes a `..:` address to the
  holder through the binding (`post`, the holder's `receive`; not `#_encl`, the declaring actor),
  a level off, until the lambda's actor runs its arm.
- erlang: the spawn context carries the holder, `{bv_holder, {Class, Pid}, Ctx}`
  (`erlSpawnCtx`); `bv_fn_down_` on the calls into an instance (`bv_inst_call_`,
  `bv_child_call_`, `bv_launch_`); a class's `self_send` of a `..` value calls `bv_up_send_`,
  a `{bv_outer_op, …, {bv_fn_value, F}, …}` to the holder, answered at its arm or sent on up.
  Found on the way: a lambda written as an arg, its body generated again, got a second arm and its
  captures were put under that one (`erlGenLambdaArgLabel` keeps the first, as a named lambda does).
- rust: a lambda arg of a call on a held instance was inlined as its body (`x + n`): it's its
  address. The two builders of that payload (an instance held by a cell; by a param or a local)
  were copies; one now (`instancePayload`). A lambda written as a value stores its captures (`rustLambdaValue`, shared with a bound
  lambda's `genRustLiftedLambda`; `rustLambdaWireRef` took none). `bv_fn_down` on the call's
  payload; a class's call of a `..` value runs `bv_up_call`, the holder found on the stack of
  states set aside (`outer_states`), at its arm (`send_to_owner`).
- Tests on every target, `functions/lambda_value.test.js` ("a lambda passed to an instance"):
  bare, bound, named, typed, as the value; with an arg, capturing a name of ours; a local named
  function; passed on to the instance's own instance; given by name; to an instance held as a
  param.
- Filed (To Do): `a-lambda-given-to-an-instance-other-than-as-a-call-s-arg` (a construction's arg,
  a field of a value, and rust's holder for a lambda called later).

### Probed

| Shapes | Target | `main` | Branch |
|---|---|---|---|
| the describe's cases (bare, bound, named, typed, whole, an arg and a capture, `&g`, two levels down, by name) | js, browser, erlang | `ex: error` | replies |
| the same | rust | doesn't build (the lambda inlined) | replies |
| the reply-shape matrix's "a call of a function value" in a class, every form | js, erlang | `ex: error` | covered by the cases above |

Also run on every target: `lambda_captures_per_call`, `lambda_arg_own_call`, `forwarded_reply`
(green). The param-held instance failed on rust (the second payload builder) and is in the test.
Not probed: a lambda passed to a held actor of another file (the wire path, unchanged).
