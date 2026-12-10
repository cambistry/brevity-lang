---
created: 2026-12-09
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
