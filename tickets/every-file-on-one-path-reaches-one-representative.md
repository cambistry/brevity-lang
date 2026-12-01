---
created: 2026-11-27
---
# Every File on one path should reach one representative

Design: `notes/file-views-and-codecs-2026-11-27.md`, "One File per path", and
`notes/file-and-dir-are-host-services-2026-11-29.md`. Depends on `file-should-be-a-host-actor`.

Want: two `File`s or `Dir`s on one path, in one compilation or several, reach the same
representative actor. The file-system actor under the root routes every message by path and
spawns the representative on the first message for it, as the DOM subsystem routes element
addresses (`notes/dom-as-actor-subsystem-2026-04-13.md`). A `sub` from any of them sees every
write. An actor beside an app (a `.mjs` module) reaches the same representative: it uses the
host's `File`, never Node's `fs` directly. js, erlang, rust.

## Decision (2026-11-29)

Taken in by `file-should-be-a-host-actor` (the user, planning the queue): its plan already hands
out one representative per path and has `.mjs` actors use the host's `File`. The Dir half goes to
`dir-of-c-is-a-keyed-collection-of-files`.
