---
created: 2026-11-29
---
# A clock should be an actor beside the board, answering subscriptions

From planning the opre sequence (2026-11-29). Builds on `a-thin-node-host-for-compiled-programs`
(done: `opre/`, `kanban/bv/process.mjs`).

```brevity
use Clock = "./clock"
sub Clock.every(seconds: 15), (_) { … }        // first fires after 15 s
sub Clock.every(seconds: 15, immediate: true), (_) { … }   // and at once
```

Want: `kanban/bv/clock.mjs`, an opre actor (`{ document, create(binding) }`) answering `every` as
a subscription: replies on the same id, one per tick, in the form a subscription to a remote
takes (`__tests__/keywords/subscribe.test.js`, "subscribe — remote"). It is the first `.mjs`
actor to answer a subscription, so it sets the pattern the terminal follows. Its timer comes
through the binding, as the process does, so tests tick it by hand. Tested in
`kanban/bv/__tests__/`, exact replies.

## Decisions (2026-11-29)

- **No tick at subscribe.** The first tick comes after the interval, as JS's `setInterval`'s
  does, unlike a `sub`'s usual initial reply. `immediate: true`, an optional named arg (false by
  default), also ticks at once. Check that a `sub` whose first reply comes later doesn't hold up
  the handler that makes it (`board.bv`'s `@start.`).
- **Each tick carries the time** as Text, ISO-8601.
