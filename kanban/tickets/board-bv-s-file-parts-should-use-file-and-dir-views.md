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
- Restatus: `tickets[t.slug].front_matter.status <- status`
  (`a-field-through-a-view-of-its-own-type-is-a-reactive-chain`).
- Create: one write of a value built purely, `TicketFile.front_matter(TicketFile(…), …)`.
- Editor: `body = tickets[slug].body`, then `tickets[slug].body <- edited`.
- No `::` and no `<!`.
