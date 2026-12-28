---
created: 2026-12-28
commit: https://github.com/cambistry/brevity-lang/compare/main...t/the-page-s-storage-and-clock-a-note-a-blocked-store-a-non-positive-interval
---
# The page's Storage and Clock: a note, a blocked store, a non-positive interval

From the review of `the-brevity-board-polls-the-branch-and-keeps-a-local-copy` (2026-12-28), which
added `use Storage` and `use Clock` as browser host services (src/codegen/browser/runtime.js,
dom_documents.js).

1. **A note.** No note records the two services, as `notes/http-is-a-host-service-2026-12-27.md`
   does HTTP: `Storage.get(key)` (Text or null), `Storage.put!(key, text)` (`{ put!: full }`), `Storage.remove!(key)` (from
   `the-brevity-board-s-copy-outgrows-localstorage`),
   `Clock.every(seconds:, immediate:)` as a subscription ended by `$unsub`; the page's alone, not
   wire's (its host has File).
2. **A blocked store.** `put!` catches `setItem`'s throw; `get` doesn't. Where storage is blocked,
   reading `localStorage` throws (`SecurityError`): the handler never replies and the caller waits
   for ever. Each op replies an `ex` instead.
3. **A non-positive interval.** `Clock.every(seconds: 0)` (or negative) is `setInterval(tick, 0)`,
   which floods the page. Refused: an `ex`, or a compile error where the arg is a literal.
4. **The board's `depsOf`** (site/board/board.bv) reads any line starting `depends_on:`, a body's
   too; it reads the front matter's alone, as site/board-js/ does.

Done when: the note is in `notes/`; a dom test of each: a blocked store's `get` and `put!` reply an
`ex`, `Clock.every(seconds: 0)` is refused, and a ticket whose body has a `depends_on:` line shows
no `!`.

## Done

1. **The note:** `notes/storage-and-clock-are-page-services-2026-12-28.md`, on this branch: the
   two services, their ops and replies, the page's alone.
2. **A blocked store** (src/codegen/browser/runtime.js): reaching `localStorage` is in a `try`;
   blocked (it throws, or there is none), each of `get`, `put!` and `remove!` replies
   `{ <op>: 'blocked' }`; `put!` meeting a full store keeps `full`. An op not its own stays
   `unhandled`.
3. **A non-positive interval:** `every` with `seconds` not above 0 replies
   `{ $sub.: 'seconds not positive' }` and begins no timer. The compile error for a literal is
   filed: `a-literal-clock-interval-not-above-0-is-a-compile-error` (top of To Do).
4. **The board page's `afterOf`** (site/board/board.bv) reads its front matter's `after:` alone.

Tests (`__tests__/browser/`): `storage_and_clock.dom.test.js`, a blocked store (an actor's call
fails, Storage's three ops reply `blocked`) and an interval of 0 and of -5 refused, with
`immediate`, never ticking; `board_page.dom.test.js`, ticket C's body holds a line `after: a, …`,
and its card has no `!`.

### Probed

Main's Storage and `$sub.` cells are read from its code; the rest are run.

| Shape | main | branch |
|---|---|---|
| `Storage.get` from an actor, store blocked | throws in the runtime: the caller waits for ever | the handler fails, `ex` (`read: 'error'`) |
| `put!` / `remove!` to Storage, store blocked | throws (`remove!`); `put!` says `full` | `blocked`, each |
| `put!`, store full | `full` | `full` |
| `sub... Clock.every(seconds: 0)` in an actor's source (dom, js in a page) | a 0 ms timer begun | no timer; the actor answers as before |
| `$sub.` to `Clock:every`, `seconds: 0` / `-5, immediate: true` | ticks (floods) | `ex`, no tick |
| a ticket's body line `after: …` on the board page | `!` on its card | none |

Not probed: Storage and Clock on any target but the browser (the page's alone; `use Storage` on
wire is refused as any unknown service is, unchanged here).
