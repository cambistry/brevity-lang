---
created: 2026-11-27
---
# board.bv's file parts should use `File[C]` and `Dir[C]`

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

## Waiting on the bracket design (2026-11-29)

Every entry here is reached with `tickets[slug]`, bracket access, which isn't designed yet. This
ticket waits with `dir-of-c-is-a-keyed-collection-of-files`; skip it in the queue until then (`design-bracket-access`).

## Decisions (2026-11-29)

- `type TicketMeta(? status: Text, ? created: Text)`: the optional-field syntax that parses.
- The Editor's scratch file lives in the app's tree, `scratch = Dir("./.scratch/*")`
  (`what-an-app-s-scratch-dir-implies`).
- Actors beside the app are reached by path (`use Clock = "./clock"`), not `host/…`.
