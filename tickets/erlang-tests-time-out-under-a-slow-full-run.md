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

## Done (2026-11-29)

- The router waits up to 15 s for each event, a module's compile included (the VM compiles it
  while it routes everything else, `brevity_router.erl`). Under load that ran out. The budget
  per event is 60 s, and an erlang test's jest timeout is 120 s (as rust's is), so a slow run
  waits instead of failing.
- A wait that does run out says it's the harness, and which event: "Erlang router: no compile of
  brevity_actor_3 within 60 s (a harness timeout; the machine may be loaded)", "no reply of
  actor 2", … (`src/codegen/erlang/index.js`).
