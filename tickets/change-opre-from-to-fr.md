---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/commit/e9d0d8c24565429a48248ea61f2ae810a818ff12
---
# Change Opre `from` to `fr`

To have consistent 2-char keys.

## Decision

- The wire key only: every message's `from` is `fr`, on every target (js, erlang, rust, browser),
  in opre's host services (File, Dir, the router) and the board's system services.
- Brevity's request group binds `fr` too: `(:fr)`, `(fr: name)`, a class's `*(x)(:fr)` (the
  user, 2026-12-15, answering `name-the-request-s-sender-in-brevity` on this ticket).
- Not renamed: opre's trace log line (`{ from, msg }`, the host's record), `resolveActor`'s
  `from` option, and runtime-internal names for the sender (params, `req_from`, `BvDep.from`).
- Design: notes/opre-fr-key-2026-12-14.md.

## Done

- The parser's request group takes `fr` (`parseRequestFields`); its errors, the tests of it
  (`functions/request_from`), docs/SYNTAX_CRIB and the comments naming the form follow.
- Rename across `src/codegen/{javascript,browser,erlang,rust}`, `src/codegen/opre_tokens.js`,
  `opre/*.mjs`, `kanban/bv/system/*.mjs`, `scripts/reply_shape_report.mjs`, every test's messages
  and fixture actors, and the docs that show messages (USAGE, docs/CAM, opre/README, …).
- `~/code/kulakanban` runs a copy of `kanban/` on this checkout's `opre`: once this lands, its
  copy of `kanban/bv/system/*.mjs` must be refreshed with the rest, or its services reply to
  nobody.

### Probed

One script, main (key `from`) beside the branch (key `fr`), each post compared after mapping the
key: a handler's call, a function's (`:viaH`'s `h`), a lambda's (`over`), a guard and a tail,
`(:from)` bare, `(from: f)` named, a direct local call's `(:from)`, an instance's call and its
constructor's `(:from)` (on the branch, `(:fr)`, `(fr: f)`), a subscription, a one-way write, an unhandled op, a bracketed `fr`.

| Shape | js main / branch | erlang main / branch | rust main / branch |
|---|---|---|---|
| all 14 steps above | same | same | same |

The targets agree with each other too, but for rust's request ids on `watch.`/`put.` (`6`, `7`
beside `4`, `5`), the same on main. Not probed: the browser target (its suite covers its router:
`bare_address_fields.dom`, `closure_child.dom`).
