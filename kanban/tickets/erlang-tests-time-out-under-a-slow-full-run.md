---
created: 2026-11-29
---
# Erlang tests time out under a slow full run

Seen 2026-11-29, three full runs of `npm run test` that took 586–658 s (about 3 min is usual):
one erlang test each time failed with "Erlang router timeout waiting for event" (15 s,
`src/codegen/erlang/index.js`): `functions/implicit_return` and
`functions/closure_subscribe_interop` once, `functions/higher_order` twice. Each passes alone,
repeatedly. The runs were slow because the machine was loaded (another worker running).

Want: a full run is green whatever the load, or a timeout says it's a timeout of the harness,
not a failure of the program. Look at what the router waits for, and whether 15 s is a budget
per event or per test.
