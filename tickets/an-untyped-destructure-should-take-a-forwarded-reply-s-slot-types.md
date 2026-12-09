---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/an-untyped-destructure-should-take-a-forwarded-reply-s-slot-types
---
# An untyped destructure should take a forwarded reply's slot types

Follow-up of `no-type-is-a-compile-error-everywhere`, from its fourth review (2026-12-09). Beside
`the-checks-meet-no-unknown-type`.

Today: a destructure's arity follows a reply that forwards one call; its untyped slots' types
don't.

```brevity
pair = () -> { return 1, 2 }
g = () -> { return pair() }
@f = {
  x, y = pair()                 \ compiles
  x, y = g()                    \ "'x' needs a type: nothing gives its slot one. Write it: 'x T'"
  x Integer, y Integer = g()    \ compiles
}
```

The same for `g = () -> { pair() }` and a public `@g`. Compiled on js, erlang and rust
(2026-12-09).

Want: `x, y = g()` types `x` and `y` as `pair`'s slots, as `x, y = pair()` does. Runtime tests on
every target.

## Note from review of `the-checks-meet-no-unknown-type` (2026-12-09)

The same gap from a class's function: a destructure of a file-level function's reply gets no slot
types there. On `main` and that branch, js, erlang and rust:

```brevity
pair = () -> { return 1, "x" }
Box = *{
  @run = {
    a, b = pair()                 \ "'a' needs a type: nothing gives its slot one. Write it: 'a T'"
    return a
  }
}
```

`a Integer, b Text = pair()` compiles. Want it typed as at file level, with a runtime test.

## Done

- A destructure of a call takes its slots' types through a forward: the called function's reply
  that forwards a call is that call's (`oneReplyShape`'s `forward`; `forwardedShapes`,
  src/validate.js: an own function or a lambda local by `ownCallShapes`, a call on an instance by
  its class's method). `x, y = g()` where `g` returns `pair()`, or has it as its value, or is
  public (`@g()`), types `x` and `y` as `pair`'s slots.
- In a class's function, a call of one of the file's functions finds it in the file's actor
  (`destructureSlots`): `a, b = pair()` there is typed as at file level.
- Tests in `functions/forwarded_reply.test.js`, every target: by return, as the function's value,
  a public function, and in a class's function.
- Found: `a-class-function-s-destructured-name-reads-the-file-s-binding-of-that-name`
  (Exterminate): the test's class names its locals `p, q` beside the file's `b`.
- Not here: `x, y = g()` where `g` returns `b.pair()` (a call on an instance) is refused for its
  arity on `main`; `destructuring-a-function-s-forwarded-instance-reply` (in Review) types that one.

## From review (2026-12-09)

Accepted. Two conflicts with `main` (f9ac8e7d) to settle when it's refreshed or landed:

- `src/validate.js`, the import from `./return_shapes.js`: take this branch's line (it has both
  `scopeTypesEnc` and `ownCallShapes`).
- `__tests__/functions/forwarded_reply.test.js`: `destructuring-a-function-s-forwarded-instance-reply`
  added handlers and an `it` at the same two places. Keep both sides; the `it` from `main` ("an
  instance's reply a function forwards…") needs its closing `);` and `});` put back before this
  ticket's `it`. Probed so resolved: the file passes on js, erlang and rust.
  `fix-erlang-a-lambda-local-s-braced-reply-of-a-captured-name-is-an-internal-error` (Accepted)
  conflicts in the same file the same way.

Left, on `main` too: `one-answer-to-what-a-call-replies` (To Do).
