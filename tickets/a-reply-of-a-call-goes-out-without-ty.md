---
created: 2026-12-01
---
# Fix: a reply of a call goes out without `ty`

From `find-op-and-re-that-travel-without-ty`; rule in notes/untyped-messages-are-suspect-2026-11-27.md.
A reply whose value is a call's result carries no `ty`, though the callee's reply type is known:
its signature types it, or the reply it got carried `ty`. About 57 expected outputs record it.

- A member call on an in-file class: `classes/return_actor_call.test.js:83` (`return b.one()`,
  `@one = { return 1 }`), `classes/init_order.test.js:136` (`o.x()`), `functions/return_shapes.test.js:562`,
  `keywords/if.test.js:920`. Comments in `return_shapes` and `if` call the gap intended: they go.
- An own function or local lambda in a named field: `functions/higher_order.test.js:369`
  (`return r: f(1)`, `f = (x Integer) -> x + 1`), `functions/public_return.test.js:235`,
  `syntax/keyword_names.test.js:188` and `:224`, `functions/implicit_return.test.js:331`.
- A remote service's reply relayed: `services/file.fs.test.js:64,79`, `services/file_views.fs.test.js:182`
  (the File document types them; the reply that came in had `ty`).

Not gaps: a lambda with untyped params (`implicit_return.test.js:177`, `return.test.js:194`) and a
call through a value typed only `Function` (`higher_order.test.js:383,397`).

Want: each carries `ty` on js, erlang and rust, and the tests assert it.
