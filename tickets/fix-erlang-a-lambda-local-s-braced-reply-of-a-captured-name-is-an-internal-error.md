---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/fix-erlang-a-lambda-local-s-braced-reply-of-a-captured-name-is-an-internal-error
---
# Fix: erlang: a lambda local's braced reply of a captured name is an internal error

Follow-up of `no-type-is-a-compile-error-everywhere`, from its fourth review (2026-12-09). Landed
with it, known.

Problem: a lambda local whose braced body returns a name from around it, then called, doesn't
compile on erlang: "internal: a reply's value reached erlang codegen with no type". js and rust
compile each; before that ticket landed, erlang did too.

```brevity
@f = (n Integer) -> {
  p = () -> { return n }
  return p()
}
```

| Shape | erlang |
|---|---|
| the above | the internal error |
| `p = () -> { return n, n }` | the same |
| a captured local (`n Integer = 3`), or a `Text` param | the same |
| inside a class's function (`Box = *(n Integer) -> { @get = {…} }`) | the same |
| `v Integer = p()`, `return r: p()`, `{ p() }` | the same |
| `p = () -> { return pair() }` then `return p()` (`pair` an own function of two values) | the same |
| `p = () -> n` (unbraced) | compiles |
| `p = () -> { return @c }` (a cell) | compiles |
| `p = (m Integer) -> { return m, m }` (its own param) | compiles |

Compiled only (2026-12-09); none was run.

Expected: each row compiles on erlang and replies as on js, with its `ty`.

Done when: runtime tests, every target: a captured param, a captured local, two values, and a
lambda forwarding `pair()`. `forwarded_reply.test.js`'s `@local` returns literals, which is why the
suite missed it.

## Done

- The root: a reply's field that names a value as it is (`return n`: `{ name, positional }`, no
  expression) wasn't read as a capture by any target's lambda capture walk (erlang
  `erlCollectFreeVars`, js `collectFreeVars`, rust `genRustLiftedLambda`). Erlang then had no type
  for it; js ran the arm with `n` undefined (an error at run time); rust didn't build. Each reads it
  now.
- Erlang: a capture carries its type where the lambda was made, and a lambda handler's scope holds
  its captures' types and the actor's cells' (a class's param, `Cap = *(n Integer)`).
- Rust: a capture is read back as its type (it was always read as an `Integer`: a captured `Text`
  replied `0`).
- A lambda's sole reply of one own call of several values forwards it whole, as a function's does
  (`src/as_check.js`, `bindActorCalls`): js replied one value of it, an error.
- Tests in `functions/forwarded_reply.test.js`, every target: a captured param, a captured `Text`
  local, two values, in a class's function, bound and as a named reply, and a lambda forwarding
  `pair()`.
- Not here: `{ p() }`, a lambda local called as the function's last line, is unbound on rust,
  on `main` too: `rust-a-no-param-lambda-with-a-braced-body-called-as-the-tail-is-unbound`
  (Exterminate).

## From review (2026-12-09)

Accepted. Two conflicts to settle when it's refreshed or landed:

- **With `main`** (96b97b5c), `__tests__/functions/forwarded_reply.test.js`:
  `destructuring-a-function-s-forwarded-instance-reply` added handlers and an `it` at the same two
  places. Keep both sides. The second hunk splits mid-block: the `it` from `main` ("an instance's
  reply a function forwards…") needs its closing `);` and `});` put back before this ticket's `it`.
  Probed so resolved: the file passes on js, erlang and rust.
- **With `erlang-two-handlers-local-functions-of-one-name-share-captures`** (Accepted),
  `src/codegen/erlang/statements.js`: both edit the `lambdaHandlers.push` lines in `genLocals`,
  that one adding `scope: body`, this one `typeEnc: typeEnv?.get(v)` to each capture. Keep both.
  The two together weren't run.

Left, filed as `a-lambda-local-replying-a-captured-list-or-calling-a-captured-actor` (To Do).

