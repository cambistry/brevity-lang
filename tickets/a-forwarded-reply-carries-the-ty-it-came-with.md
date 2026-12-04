---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/61b7043732bb07ee63720d6ec0fefdcb1154ee09
---
# Fix: a forwarded reply carries the `ty` it came with

Split from `a-reply-of-a-call-goes-out-without-ty`. A function that returns a call's reply whole
(`return b.one()`, `return b.two()`, `return Svc.t()`) binds it to a local Object and replies
it as it came (`localObject`), but the call's `ty` doesn't come with it: js `#send` resolves
with the reply's values only, and the forwarding reply sets no `_ty_re`
(`src/codegen/javascript/classes.js`, `_fnResult.forwarded`). Erlang and rust likewise.

Seen: `__tests__/classes/return_actor_call.test.js` (12 outputs: `sole`, `several`, `wholeNamed`,
`withArg`, `chained`, `go`…), `functions/return_shapes.test.js:562`, `classes/init_order.test.js`,
`keywords/if.test.js:920`, the File service relays (`services/file.fs.test.js:64,79`,
`services/file_views.fs.test.js:182`).

Want: the forwarded reply carries the `ty` the call's reply had, on js, erlang and rust, and the
tests assert it.

## Decisions (2026-12-01, while building)

- **Tagged as the sender knows it:** the forwarded reply's `ty` is the called function's one
  known shape (a class of the file, through forwards and chains, or a service's document),
  worked out once in the front end (`src/call_types.js` markForwardedReplies), the same on every
  target. Carrying the reply's own tags through the bind at runtime is
  `a-forwarded-reply-of-a-union-is-tagged-by-its-value`, for a function whose shape is a union.
- **Not forwards:** the File relays and `if.test.js:920` bind a call's values untyped and reply
  those; that rule is `an-untyped-bind-of-a-call-takes-its-known-type`.
