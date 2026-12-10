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

## Blocked (2026-12-09)

A question: how does an instance name a lambda of the actor that passed it?

Why it errors: `k.f(() -> 1)` passes the lambda's value, its address relative to the file actor,
`#<:r:@0>` (notes/lambda-address-2026-11-30.md). The instance (`K`, its own actor) calls it
through its own dispatch (js `#_selfRead`/`#selfSend`; erlang the same), where `:r:@0` names no
arm, and errors. The note's table gives an instance's lambda as seen from its actor
(`#<:~Box:1:make:@0>`), but not the reverse: an actor's lambda as seen from an instance it built.
No test runs a lambda passed to an instance or a held actor (`functions/bang.test.js` only
compiles `c.give!(() -> …)`). An instance holds `#_at` (its address under its actor) and
`#_encl` (its enclosing actor) on js.

Options:
1. **Translate it where it crosses in,** as a value leaving an actor is: from the instance, the
   actor's `#<:r:@0>` is written with a token for "the actor around me" (say `#<..:r:@0>`), and a
   call to it goes up the chain. A new address form, every target.
2. **The instance sends any relative address it doesn't answer up its chain** (`#_encl`), as
   outer reads go. No new form, but its own `#<:@0>` and its actor's would clash: lambdas are
   numbered per actor.
3. **Every address in process is relative to the file actor,** an instance's own lambdas included
   (`#<:~K:1:make:@0>` even inside it). One root, no translation in process; changes the note's
   "from the instance".

Leaning 1: it keeps "a lambda's value is its address relative to its actor" and adds the one
perspective the note lacks; 2's clash is real.

Done: reproduced on js (the generated `@f` arm: `#_selfRead(_bv_ans, f, …)`, `f` the parent's
address). No code yet. Next, once answered: the translation on js, erlang and rust, and a test
on every target (bare, named, bound; a lambda capturing a name of the actor's function).

## Answer

Agree: 1
