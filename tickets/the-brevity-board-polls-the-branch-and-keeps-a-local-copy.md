---
created: 2026-12-27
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

## Done

On `t/the-brevity-board-polls-the-branch-and-keeps-a-local-copy`.

- **Storage and Clock**, browser host services (src/codegen/browser/runtime.js, dom_documents.js):
  `Storage.get(key)` (Text or null) and `Storage.put!(key, text)` on localStorage, its Text read
  and replied as the wire has it (`argsOf`, `hostRe`), a full store `{ put!: full }`;
  `Clock.every(seconds:, immediate:)` answered as a subscription (`$sub.`, ended by `$unsub`), on
  the page's timers or a test's (`__bv_timers__`).
- **site/board/board.bv:** the copy (head, blob lines, texts by sha, shas by path) in cells, kept
  in Storage. Each tick `poll!` reads the head; a new one (`take!`) reads its tree and queues the
  files whose sha the copy lacks; eight readers, fired together, take the queue in turn. The
  columns are arranged every 200 files and with the last (an arrangement is the costly part: every
  25 took 140 s for the branch's 1400 files, every 200 about 30 s). A read that failed is read
  again at the next tick (no `catch` takes an `ex` yet, so it ends the reader that met it). One
  poll at a time: a tick while one is in flight passes (two overlapping wrote one head's file
  list under the other's head), and after three such the one in flight is taken to have failed. Cards
  carry a title and a `!` (`bang`, `bang late`, as site/board-js/'s rule).
- **site/board/t.bv** reads its ticket by `HTTP.get`, not a synchronous request through the grant.
- **A page's fault goes to the console** (the page binding's `fault`): a fired message that fails
  was silent before.
- Tests: `__tests__/browser/storage_and_clock.dom.test.js` (Storage's reads, its Text whole both
  ways, a full store, an op not its own; Clock with `immediate`, each interval, `$unsub`) and
  `__tests__/browser/board_page.dom.test.js` (the board on a branch the test page serves at
  GitHub's paths, the clock ticked by hand: a first visit reads every file; a commit reads only
  the changed files and shows without a reload; a return visit reads the head and no file; a
  failed read is read again).
- Live, in WebKit against GitHub (2026-12-27): 1407 files in about 30 s on a first visit; a
  revisit shows the columns at 2 s with one API call.

Worked around in the board, each filed: `take!` holds the writes `poll!`'s branch can't
(`a-call-line-inside-an-if-branch-is-taken-as-the-branch-s-value`), `texts <- Map.put(…)` in
`sync!`'s nested branch (the same), readers not `over(todo) (l) -> { fetchFile(l)... }`
(`js-a-fire-inside-a-lambda-never-runs`; a reader firing itself, `a-silent-function-firing-itself-has-no-type`),
`cardsOf(…)` bound before `List.concat` (`a-local-function-s-call-as-a-stdlib-arg-isn-t-its-value`).
Also filed: `a-call-in-markup-s-interpolation-shows-its-reply-s-object`, and the follow-up
`the-brevity-board-s-copy-outgrows-localstorage` (To Do).

### Probed

Storage and Clock are the browser's alone: `main` has neither (`use Storage` is refused there,
no document). Run in WebKit, in a page.

| Shape | main | branch |
|---|---|---|
| `Storage.get` bound untyped (`u = Storage.get("a")`) | refused | `1` |
| in a lambda (`List.map(ks) (k Text) -> { (Storage.get(k) ?? "?") as Text }`) | refused | `1,2` |
| a function's whole value (`whole = (k Text) -> Storage.get(k)`) | refused | `2` |
| a guard and a tail (`if (t == null) { return "none" }`) | refused | `1`, `none` |
| `Storage.put!` in a writer, in a handler, top level | refused | kept, read back |
| a Text with `\` and `#<`, kept and read | refused | whole (dom test) |
| `sub... Clock.every(seconds: 60, immediate: true)` | refused | at once, then each tick (dom test) |
| the board: first visit, commit, return visit, failed read | (reads once, at load) | dom test, and live |

Seen, not explained: under the full suite's load, a first visit in the board's dom test read
the head twice (each file and the tree once); alone it reads it once. A second poll finding the
head unmoved does nothing more, and the test allows it; what starts it wasn't found.

Not probed: Storage and Clock on js, erlang and rust (browser services only; their tests are
`*.dom.test.js`); a ticket page's HTTP failure (`t.bv` shows nothing, as the XHR's `''` did not).
The board's arrangement fails on erlang (`{ try: error }` on the same fixture): the stdlib-arg bug
above, on erlang an error; the board runs only in the page.
