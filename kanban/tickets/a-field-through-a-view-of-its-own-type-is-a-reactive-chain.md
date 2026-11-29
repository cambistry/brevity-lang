---
created: 2026-11-28
---
# A field through a view of its own type should be a reactive chain, written with `<-`

From `element-writes-derive-from-a-view-s-get-and-put` (decided 2026-11-28). Builds on
`a-set-clause-gives-a-type-s-view-a-put`. Design: `notes/type-views-get-and-put-2026-11-28.md`,
"On a cell".

```brevity
type TicketMeta(status: Text?, created: Text?)
type TicketFile(Text) {
  front_matter = (doc TicketFile) -> TicketMeta
  set front_matter = (doc TicketFile, fm TicketMeta) -> TicketFile
}
md *TicketFile = TicketFile("…")
md.front_matter.status <- "done"     // get, replace the field, put, write md
```

Want: `front_matter` is its own type, and `md.front_matter.status` is a chain on the cell: a
read of it follows `md`, and `<-` on it writes back through each view's put. No `update`
needed. A put that fails fails the whole write.

Open: what `<-` on a dot chain means in general
(`investigate-dot-chains-on-a-cell-derive-a-live-cell`).
