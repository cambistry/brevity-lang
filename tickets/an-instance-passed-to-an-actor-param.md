---
created: 2026-12-08
commit: https://github.com/cambistry/brevity-lang/compare/main...t/an-instance-passed-to-an-actor-param
---
# An instance passed to a param of `Actor`

Found on `a-function-s-params-are-written`, writing the type of a param that takes an actor.

```brevity
@Box = *{ @who = { return "public" } }
untyped = (b Actor) -> { return b.who() }
@go = { return untyped(@Box()) }
```

1. Refused on every target: `'untyped()' positional arg 1: '@Box' is not assignable to 'Actor'`.
   `assignableEnc` (src/validate.js) has no rule that an instance is an `Actor`; a class value
   (`echo = (k Actor) -> k`, `echo(@N)`, `__tests__/classes/actor_value.test.js`) passes.
2. With that rule added (`to === 'Actor' && isInstance(from)`), js replies `re: ['public']`, but
   erlang replies `re: [null]` and rust `re: [['public']]` (wrapped): the reply of a call on an
   `Actor` param isn't unwrapped as one on an `Anything` param is. The same across files:
   `read = (w Actor) -> { return w.get() }` with `read(Svc.Counter(5, step: 2))`
   (`__tests__/classes/public_class_across_files.test.js`, "an argument").

Tests: the cases above with `Actor`, beside the `Anything` ones in
`__tests__/classes/public_class.test.js` ("passing an actor to a function") and
`public_class_across_files.test.js`, on every target.

## Done

- An instance of a class is an `Actor` (`assignableEnc`, src/validate.js).
- A call on an `Actor` param forwards its reply whole, as one on an `Anything` param does
  (`onUntyped`, src/as_check.js): rust replied it wrapped.
- Erlang holds the process of an instance an `Actor` param is passed (`mayHoldBuiltActor`,
  src/codegen/erlang/statements.js, one helper for the two param readers); `bv_held_pid_` reads back
  only an instance's address (`#<:C:N>`), so an actor's own address or a grant passed to an `Actor`
  param stays an address.
- Tests, every target: `public_class.test.js` ("passing an actor to a function": an `Actor` param of
  an instance made in place, held in a local, passed by name, and a bind typed `Actor`), and
  `public_class_across_files.test.js` ("an argument to a param of `Actor`").
