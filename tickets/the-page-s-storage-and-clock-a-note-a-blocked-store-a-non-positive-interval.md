---
created: 2026-12-28
depends_on: the-brevity-board-s-copy-outgrows-localstorage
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
