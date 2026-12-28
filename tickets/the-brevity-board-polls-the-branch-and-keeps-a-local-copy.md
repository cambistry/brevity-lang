---
created: 2026-12-27
depends_on: the-page-s-services-reply-text-unescaped
commit: https://github.com/cambistry/brevity-lang/compare/main...t/the-brevity-board-polls-the-branch-and-keeps-a-local-copy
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

## Decisions (2026-12-28, the user)

- **The API's JSON is read through `HTTP.get`, and parsed by the JS grant** with no I/O: the text
  given to it as an escaped JS string literal. Reading JSON in Brevity is its own ticket,
  `read-json-into-a-declared-type`.
- **A `Storage` service in the browser,** a host service as `HTTP` is: `use Storage`,
  `Storage.get(key)` replying Text or null, `Storage.put!(key, text)`. Wire's host has File for
  this and doesn't serve it.
- **`use Clock`, bare,** a browser host service as `HTML` and `HTTP` are, answering
  `sub... Clock.every(seconds: 60)` as bv's clock does.

Done when: the page shows every ticket's title and `!`, and a change to the branch (a stand-in
in a dom test: the clock ticked by hand, the API and raw served by the test page) shows without a
reload; a return visit with nothing changed reads no file.

## Blocked (2026-12-28)

Waits on `the-page-s-services-reply-text-unescaped`: the JS grant evaluates its code still
escaped, so the API's JSON, handed to it as a JS string literal, fails to parse (`{ eval: error }`)
on its first `\` or `'`.

Done on `t/the-brevity-board-polls-the-branch-and-keeps-a-local-copy` (WIP 87873c59d):
- **Storage and Clock** in the browser (src/codegen/browser/runtime.js, dom_documents.js):
  `Storage.get(key)` (Text or null) and `Storage.put!(key, text)` on localStorage; `Clock.every`
  answered as a subscription, by the page's timers or a test's (`__bv_timers__`). Probed in
  WebKit: four ticks in 3.5 s with `immediate`; a kept `a\#<x>` read back whole.
- **site/board/board.bv** rewritten: the copy (head, blob lines, texts by sha, shas by path) in
  cells, mirrored to Storage; `poll!` on each tick reads the head, and when it moves the tree, then
  fires a read for each file whose sha it lacks (`over(todo) (l Text) -> { fetchFile(at, l)... }`),
  arranging the columns every 25 and with the last. Cards carry a title and a `!` (`bang`,
  `bang late`, as site/board-js/'s rule). It compiles.

Next: with the grant fixed, run it live (a first visit, a change, a return visit reading no file),
then the dom test the Done-when names (the clock by `__bv_timers__`, the API and raw paths served
by the test page), the `### Probed` table, and t.bv's ticket page, which still reads by the grant.
