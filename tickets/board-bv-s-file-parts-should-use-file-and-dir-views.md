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

## Blocked (2026-12-01)

Waits on the user: the ticket is marked "THIS NEEDS REWRITING BASED ON LANGUAGE CHANGES", and
its Want list predates later notes (e.g. `notes/bracket-access-2026-11-30.md`, the host-service
notes of 11-29). Question: rewrite the Want list yourself, or have me draft it from the newest
notes for you to correct? Leaning: I draft it, you correct it, then I implement.
Done: nothing on the branch. Both blockers (`design-bracket-access`,
`dir-of-c-is-a-keyed-collection-of-files`) have landed.
