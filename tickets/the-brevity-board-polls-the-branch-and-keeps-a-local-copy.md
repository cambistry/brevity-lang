---
created: 2026-12-27
depends_on: the-browser-serves-http-as-a-host-service
---
# The Brevity board polls the branch and keeps a local copy

Split from `the-browser-serves-http-as-a-host-service` (the user, 2026-12-27). The Brevity board
(site/board/) reads the `kanban` branch once, at load, by synchronous reads: titles from slugs, no
dependency `!`, and nothing changes until a reload.

The model (the user): poll the repo once a minute while the page is open, and drive the reactive
model off a local copy of the branch head, as the bv board does off its `.kanban` worktree
(`sub... Clock.every(…)` → `Sync.poll`, the model reading `File` and `Dir`, kanban/bv/__main__.bv).

## Decisions (2026-12-27, the user)

- **A clock like bv's** (kanban/bv/system/clock.mjs): a browser service answering
  `sub... Clock.every(seconds: 60)` with a tick each interval.
- **The local copy is in memory and localStorage:** each file kept by its blob sha across visits,
  so a return visit reads only what changed; the model's cells are filled from it.
- **The poll:** a conditional read of the branch head (`api.github.com/.../commits/kanban`: the
  browser revalidates with the ETag, and a 304 isn't counted against unauthenticated REST's 60 an
  hour); when the head moves, one tree read, then only the files whose blob sha changed, each read
  at its sha through `HTTP.get` (`raw.githubusercontent.com/.../<sha>/<path>`, or by blob).
- The columns, cards, titles and `!` (as site/board-js/ has it: red in Queued while a dependency
  won't land before the ticket is reached) follow from the copy's cells, through holes and slots:
  a change on the branch shows within a minute, with no reload.

Done when: the page shows every ticket's title and `!`, and a change to the branch (a stand-in
in a dom test: the clock ticked by hand, the API and raw served by the test page) shows without a
reload; a return visit with nothing changed reads no file.
