---
created: 2026-11-27
---
# board.bv's file parts should use `File[C]` and `Dir[C]`

THIS NEEDS REWRITING BASED ON LANGUAGE CHANGES.

`kanban/speculative/board.bv` keeps current with each decision
(`make-kanban-speculative-board-bv-compile-and-run`). Its file parts still use the 11-25 design:
`*Map[…] = Dir(…)`, `FrontMatter[…]`, `:file`.

Want: they read as `notes/file-views-and-codecs-2026-11-27.md`'s "The board, applied", revised
by `notes/type-views-get-and-put-2026-11-28.md`:

- `type TicketFile(Text)` with `front_matter` / `set front_matter` and `body` / `set body`;
  `type Lines(Text)` with `as List[Text]`, `lines` / `set lines` and `from`. No generics.
- `Dir[TicketFile]`, `Dir[Lines]`, `File[Lines]`.
- Reads: `tickets[slug].body`, `:status, :created = tickets[slug].front_matter`, typed binds.
- Restatus: `tickets[t.slug].front_matter.status!(status)`
  (`notes/type-view-chains-2026-11-29.md`; `TicketMeta` has no `set status`).
- Create: `tickets.add!(slug, TicketFile.front_matter(TicketFile(…), …))`, one write of a value
  built purely, failing if the slug exists.
- Editor: `body = tickets[slug].body`, then `tickets[slug].body <- edited`.
- No `::` and no `<!`.

## Brackets (2026-11-30)

Designed (`notes/bracket-access-2026-11-30.md`). Every entry here is reached with `tickets[slug]`,
which lands with `dir-of-c-is-a-keyed-collection-of-files`: this ticket waits for that one.

## Decisions (2026-11-29)

- `type TicketMeta(? status: Text, ? created: Text)`: the optional-field syntax that parses.
- The Editor's scratch file lives in the app's tree, `scratch = Dir("./.scratch/*")`
  (`what-an-app-s-scratch-dir-implies`).
- Actors beside the app are reached by path (`use Clock = "./clock"`), not `host/…`.

## Scope (2026-12-01, the user)

The first slice of the real board, its file layer, runnable with no terminal UI:
`kanban/bv/board.bv` and the actors it uses.

- The types `TicketMeta`, `TicketFile` (front matter and body, real view bodies that parse and
  write it) and `Lines`; the bindings `tickets`, `lists`, `columns`; the slug ↔ file functions.
- A tickets actor: load all, find, restatus, create (`if: null`, `conflict` on an existing slug),
  read and write a body; current through `sub tickets.names` and `sub tickets`.
- A lists actor: each status's cards, read and written; current through `sub lists`.
- Tested through the opre host against a fixture `.kanban`, with whole messages, as
  `__tests__/opre/files` is.

Then, in To Do: `the-board-model-places-cards-in-columns`, `the-board-s-terminal-views-and-keys`,
`the-board-s-editor-edits-a-ticket-through-a-scratch-file`,
`the-board-polls-github-on-its-clock`.

Structure (2026-12-01, the user): a substantial class goes in a file of its own under
`kanban/bv/`, reached with `use`, so it runs as its own actor and the board's parts talk across
actors. Less efficient, but the board dogfoods the language, and cross-actor messaging is its heart.

## Decisions (2026-12-01, the user)

- **A new board, not the speculative one.** `kanban/speculative/board.bv` stays as it is, for
  reference. The real `board.bv` is built under `kanban/bv/`, beside its actors (clock, git,
  process, terminal).
- **Slugs by two functions.** `Dir[C]` keys are filenames (`abc.md`): the board maps them with
  two small functions, a slug's file (`"#{slug}.md"`) and a file's slug.
  `a-dir-keyed-by-a-type-over-its-filenames` may replace them later.
- **Watched, not polled.** Tickets and lists are watched and update at once:
  `sub tickets.names`, `sub tickets, (f, d)`, `sub lists, (status, l)`. The 15-second clock
  polls GitHub (fetch), not the files. `r` stays.
- **Scratch:** `scratch = Dir("./.scratch/*")`, one file per ticket, named by its slug
  (`what-an-app-s-scratch-dir-implies`, `notes/app-scratch-files-2026-12-01.md`).
- **The file forms** (today's design, `notes/dir-names-entries-and-path-2026-12-01.md`,
  `notes/type-view-chains-2026-11-29.md`):
  ```brevity
  use Dir, File
  type TicketMeta(? status: Text, ? created: Text)
  type TicketFile(Text) {
    front_matter = (d TicketFile) -> TicketMeta
    set front_matter = (d TicketFile, m TicketMeta) -> TicketFile
    body = (d TicketFile) -> Text
    set body = (d TicketFile, b Text) -> TicketFile
  }
  tickets = Dir[TicketFile]("../../.kanban/tickets/*.md")
  lists = Dir[Lines]("../../.kanban/lists/*")
  columns = File[Lines]("../columns")
  ```
  Read `tickets[f].body`, `tickets[f].front_matter`; restatus
  `tickets[f].front_matter.status!(s)`; create
  `tickets[f].write!(TicketFile.front_matter(TicketFile("# #{title}\n"), TicketMeta(:status, :created)), if: null)`
  (`"conflict"` if it exists); edit `tickets[f].body <- edited`; lists by `lists.names`,
  `lists[status].lines`, `lists[status].lines <- cards`.


## Blocked (2026-12-01)

Waits on `a-list-of-a-type-goes-on-the-wire-in-its-wire-form` (Queued, just ahead): the tickets
actor's `@all` replies a `List[Ticket]`, whose elements go out with `__type`.

**Done (WIP on `t/board-bv-s-file-parts-should-use-file-and-dir-views`):**
- `kanban/bv/main.bv` (root: `use Tickets = "./tickets"`, `@start.` launches `Tickets.watch()...`).
- `kanban/bv/tickets.bv`: `TicketMeta(status: Text | null, created: Text | null)` (nullable, not
  `? status`: an absent key reads null, and an optional field can't hold null); `TicketFile` with
  `front_matter` / `set front_matter`, `body` / `set body`, and helpers `field`, `head`;
  `tickets = Dir[TicketFile]("../../.kanban/tickets/*.md")`; `fileOf` / `slugOf`; `ticketFrom`;
  `@all`, `@find`, `@load!`, `@restatus!`, `@create!`, `@body`, `@set_body!`, `@watch.` (names only
  so far); `@probe_*` handlers to remove.
- `src/type_namespaces.js`: a Dir entry key computed by a call is bound first (`bindKey`), and a
  statement whose only change is that bind keeps it.
- `kanban/bv/__tests__/tickets.test.js`: the opre host over a temp tree; a load case; a probe case
  to remove.
- Calls given as construction args, or as a lambda's tail, are bound typed first: the bug is
  `a-call-given-as-a-construction-s-argument-gives-its-value` (Exterminate).

**Next:** rebase on the fix; finish the tickets actor's cases (find, restatus, create, conflict,
body read and write, the watches: names and each ticket); the lists actor (`Dir[Lines]`) and
`columns` (`File[Lines]`); remove the probes; the structure note in `notes/`; test:board and full
suite; land.
