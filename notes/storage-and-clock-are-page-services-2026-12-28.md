# Storage and Clock are services of the page — 2026-12-28

Follows `http-is-a-host-service-2026-12-27.md`: a service by a bare name, reached by a message.
These two are the browser's alone, served by its runtime (src/codegen/browser/runtime.js; their
documents in dom_documents.js). The wire host serves neither: an actor there keeps text in `File`
and has its own timers.

## Decision

- **`use Storage`: Text kept by a key across visits,** in the page's localStorage.
  - `Storage.get(key)` replies the `Text` kept, or `null` for a key none is kept under.
  - `Storage.put!(key, text)` keeps one, its Text whole (escaped on the wire as any Text is).
  - `Storage.remove!(key)` drops a key's.
  - A store with no room: `put!` replies an `ex`, `{ put!: 'full' }`.
  - A store the page may not reach (blocked: reaching localStorage throws a `SecurityError`):
    every op replies an `ex`, `{ get: 'blocked' }`, `{ put!: 'blocked' }`, `{ remove!: 'blocked' }`.
    The call that receives it fails in turn, as any call does, rather than waiting for ever.
- **`use Clock`: `Clock.every(seconds:, immediate:)` is a subscription,** `sub... Clock.every(seconds:
  60), (now Text) -> …`: the time, ISO-8601, after each interval, and at once as well with
  `immediate: true`. `$unsub` ends it.
  - `seconds` not above 0 is refused: an `ex`, `{ $sub.: 'seconds not positive' }`, and no timer
    is begun. An interval of no time would flood the page.

## Open

- A literal `seconds` not above 0 could be a compile error where the call is written, rather than
  an `ex` when it runs.
- Storage's other ops (listing keys, clearing) and an `ex` a caller can catch, once `catch` takes
  one.
