---
created: 2026-11-27
---
# Element writes should derive from a view's get and put

Design: `notes/type-views-get-and-put-2026-11-28.md`, "On a cell". Depends on
`a-set-clause-gives-a-type-s-view-a-put`.

Today: `<-` on a dotted name is only the `set` view itself (the ticket before this), or a field
through a view (Status, below).

Expect: a view with a `set` whose get is List- or Map-shaped, or a type with fields, gives writes
to its elements and fields with nothing more declared: get, change the one element, put, write
the cell. A put that fails fails the whole write. No `set` on the view is a compile error.
`as` stays read-only: `ls[1] <- …` through `as List[Text]` is not a form. Every target.

```brevity
type Lines(Text) {
  lines = (ls Lines) -> List[Text]
  set lines = (ls Lines, xs List[Text]) -> Lines    // fails on a line feed in a line
}
type TicketMeta(status: Text?, created: Text?)
type TicketFile(Text) {
  front_matter = (doc TicketFile) -> TicketMeta
  set front_matter = (doc TicketFile, fm TicketMeta) -> TicketFile
}

ls *Lines = Lines("a\nb\nc")
ls.lines[1] <- "x"                    // get, replace one, put, write
ls.lines[1] <- "p\nq"                 // fails: the put fails
md.front_matter.status <- "done"
```

Related: `investigate-dot-chains-on-a-cell-derive-a-live-cell` asks what `<-` on a dot chain
means in general.

## Decisions (2026-11-28)

- **No `[]` access or writes through a view in this series.** `ls.lines[1] <- "x"` and
  `m.view["k"] <- v` are later work.
- **A field through a view** (`md.front_matter.status <- "done"`) is supported without
  `update`, as its own follow-up, `a-field-through-a-view-of-its-own-type-is-a-reactive-chain`.
- **A put's shape is the programmer's;** what a write through it takes follows from how it is
  written.

## Status (2026-11-30)

The field case is done in `a-field-through-a-view-of-its-own-type-is-a-reactive-chain`. What's
left is element writes through a view (`ls.lines[1] <- "x"`, `m.view["k"] <- v`), which waits on
`design-bracket-access`.
