---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/d720c9f098dd0e11e11dd8314985d1979986e644
---
# Fix: a fault from a failed call logs its reason as "[object Object]"

When a handler fails because a call it made replied `ex` (here: `pickKey!` comparing an
un-annotated remote reply, `to = Carry.named(…)`), the host's fault log (`opre/host.mjs`
`recordFault`) writes `"reason":"[object Object]"` and `"stack":null`: the thrown value is the
call's `ex` object, which has no `bvEx`, `message` or `stack`. Every caller up the chain logs
the same. The bv board files tickets from these entries, so their titles say nothing.

Fix: `recordFault` renders a thrown non-Error by its wire form (the op and why, e.g.
`{"named":"…"}`); and the js runtime's catch (`src/codegen/javascript/classes.js`, the handler
`catch (err)`) passes the failed call's op along, so the entry says which call failed.
