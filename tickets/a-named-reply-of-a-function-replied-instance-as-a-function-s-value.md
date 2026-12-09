---
created: 2026-12-08
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-named-reply-of-a-function-replied-instance-as-a-function-s-value
---
# A call on an instance a function replied, as a function's value, replies a named value

From review of `infer-type-types-actor-function-and-anything-values` (accepted 2026-12-08 with
this follow-up). Starts once that ticket has landed.

```brevity
Counter = *(n Integer) -> {
  @get = () -> value: n
  @one = { n }
}
mk = () -> Counter(10)
@tailNamed = { mk().get() }     \ js: "'_': the destructure got 0 values for 1"; erlang: error
@boundNamed = {                 \ the same
  c = mk()
  c.get()
}
@tailPos = { mk().one() }       \ replies 10: a positional reply works
```

Expected of both: `re: [{ value: 10 }], ty: [{ value: 'Integer' }]`. Probed on that ticket's
branch, js and erlang (2026-12-08); rust not run. The same call bound first passes
(`:value Integer = c.get()`), and so does an instance from a construction, on `main`:
`c = Counter(10)`, then `c.get()` as the function's value. So it is the function-replied
instance's path that reads a named reply as a positional one.

Tests: `@tailNamed` and `@boundNamed` at runtime on every target, beside
`__tests__/types/value_types.test.js`.

Before `no-type-is-a-compile-error-everywhere` (in WIP, flagged blocked) goes on.

## Done

- The cause (src/as_check.js): a function's value that is a call on an actor binds like a `return`
  of it and forwards the reply whole (`returnTailCall`), but only for a constructed actor
  (`onActor`); a `Reply`'s fields already covered an instance a local holds (`onUntyped`). Now the
  tail does too, with the body's names in scope (`c = mk()`, then `c.get()`), for a call replying an
  instance (`mk().get()`), and for a file-level bind of one (`fb = mk()`: an actorish name by its
  value's type, as a construction's is).
- `__tests__/types/value_types.test.js`, every target: `@tailNamed`, `@boundNamed`, `@fileNamed`,
  each `re: [{ value: 10 }], ty: [{ value: 'Integer' }]`. Rust replied the value already but tagged
  it `null`; it's tagged now.
- Probed beside it: a mixed reply (`mk().both()`) forwards on every target. A named reply forwarded
  by a call *of a function* as a function's value (`{ typedParam(mk()) }`), by a bound lambda's call,
  or into a named field (`return r: mk().get()`) still reads one value: that's "a call for one value
  replies one" and its forwarding question, `no-type-is-a-compile-error-everywhere` point 2 (the
  user's call, pending). Destructuring a named value out of such a function
  (`:value Integer = tp(Counter(10))`) fails on `main` too: `destructuring-a-function-s-forwarded-instance-reply`
  (Exterminate).
