---
created: 2026-12-08
---
# Erlang: a param of an actor or null receives null

From the review of `an-instance-passed-to-an-actor-param`.

```brevity
@Box = *{ @who = { return "public" } }
maybe = (b @Box | null) -> { return if (b == null) "none" else b.who() }
@go = { return maybe(@Box()) }
```

js replies `re: ['public']`; erlang `re: [null]`. The same with `(b Actor | null)`, which compiles
since `an-instance-passed-to-an-actor-param`. On `main` before it, `@Box | null` failed the same
way.

The param arrives as the instance's address, and `mayHoldBuiltActor`
(src/codegen/erlang/statements.js) turns it back into the process only for a param of no type,
`Actor` or a class name exactly: a union holding one of them isn't. Want: a union whose members
include `Actor` or one of our classes is read as they are (`bv_held_pid_`).

Also: `mayHoldBuiltActor` sits between `genTyBody`'s comment and `genTyBody`; the comment reads
as the helper's. Move it.

Tests: `public_class.test.js` "passing an actor to a function": `@Box | null` and `Actor | null`
params, given an instance and given null, every target.
