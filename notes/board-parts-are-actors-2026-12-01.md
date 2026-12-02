# The board's parts are actors of their own — 2026-12-01

Decided in discussion. Builds on `board-host-2026-11-27.md`,
`file-and-dir-are-host-services-2026-11-29.md` and `dir-names-entries-and-path-2026-12-01.md`.
`kanban/speculative/board.bv` stays as it was written, for reference; the board that runs is
built under `kanban/bv/`.

## A substantial class is a file

A substantial part of the board goes in a file of its own under `kanban/bv/`, reached with
`use`, so it runs as its own actor and the parts talk across actors:

```brevity
use Tickets = "./tickets"
use Lists = "./lists"
```

It is less efficient than classes in one file. The board dogfoods the language, and cross-actor
messaging is at its heart: the board should exercise it.

## The file layer

- **`tickets.bv`:** `tickets = Dir[TicketFile]("../../.kanban/tickets/*.md")`. A `TicketFile` is a
  front matter between `---` lines, then a body, with `front_matter` / `set front_matter` and
  `body` / `set body`. `TicketMeta(status: Text | null, created: Text | null)`: an absent key
  reads `null`.
- **`lists.bv`:** `lists = Dir[Lines]("../../.kanban/lists/*")`, one slug per line, and the
  columns file, `File[Lines]("../columns")`.
- **Slugs by two functions.** A Dir's keys are filenames (`abc.md`); the board maps a slug to its
  file and back with two small functions. A key type (`Dir[Slug, C]`) may replace them.
- **Watched, not polled.** Tickets and lists update at once, through `sub tickets.names`,
  `sub tickets` and `sub lists`. The 15-second clock polls GitHub, not the files.
- **A new ticket** is one write on condition its file is absent (`write!(doc, if: null)`),
  `conflict` when its slug is taken.

## Open

- What a view of the lists subscribes to: `lists.bv` counts its changes in a public cell for now.
