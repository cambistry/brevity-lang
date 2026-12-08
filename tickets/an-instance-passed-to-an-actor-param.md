---
created: 2026-12-08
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
