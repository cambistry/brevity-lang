---
created: 2026-11-27
commit: https://github.com/cambistry/brevity-lang/commit/b3bbabc73c7fba12d3e92585b16b58952475c527
---
# Investigate: find op and re that travel without ty

Today: some messages with args, and replies with values, go out with no `ty` or with `Anything`.
Tests that expect them encode the gap. Rule: notes/untyped-messages-are-suspect-2026-11-27.md.

Known examples:

- A layer's reply to `$get` in __tests__/classes/layers_remote.test.js (`{ re: [10], to: ':U:1' }`)
  and the `$get` replies it reads.
- erlang `bv_wire_call_` and rust `bv_wire_call` tag every arg `Anything` when the caller gives no
  tags (src/codegen/erlang/preambles.js, src/codegen/rust/program.js).
- js `#_baseSet` and `#_ctxSet` default to `Anything` (src/codegen/javascript/classes.js).

Find: every generated send or reply that can carry values with no `ty`, or with `Anything` where
the sender knows the type, on js, erlang and rust; and every test whose expected output has
`op` args or `re` values without `ty`. Give each a ticket, or fix it here when small.

## Seen (2026-12-01)

- A named reply whose values are calls goes out with no `ty`: in
  `__tests__/syntax/keyword_names.test.js`, `@byName` replies `(over: @over(0), …)` and `@members`
  `(over: c.over(0), …)`, each a named reply of Integers, and both arrive as `{ re: [{ … }] }`
  with no `ty`. (From `keyword-run-fixtures-are-built-from-the-keyword-list`.)

## Found (2026-12-01)

Of 155 expected replies with values and no `ty`, about 135 have a type the sender knows; the
rest are lambdas with untyped params, calls through a bare `Function`, and an `Anything` host value.
Of 67 expected sends with args and no `ty`, 51 are `$extend` records. Filed, in Exterminate:
`a-reply-of-a-call-goes-out-without-ty`, `a-closure-s-reply-goes-out-without-ty`,
`a-reply-of-a-typed-value-goes-out-without-ty` (with the `Object` spread question),
`a-layer-s-cell-traffic-goes-without-ty` (the ticket's `bv_wire_call` / `#_baseSet` / `#_ctxSet`
cases), `protocol-messages-travel-without-ty` (a decision first), `a-remote-call-s-args-go-without-ty`.
About 560 `objectContaining` replies without `ty` weren't judged: a partial match doesn't say `ty` is absent.
