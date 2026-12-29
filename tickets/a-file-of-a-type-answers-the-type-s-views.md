---
created: 2026-12-04
---
# A file of a type should answer the type's views

Of the reactive-reads sequence (`notes/reactive-reads-2026-12-04.md`, "A file of a type answers the type's views").

Expect: `Dir[TicketFile]`'s entry is a TicketFile with a file behind it: it answers TicketFile's
views as ops (`title`, `body`), and `$sub` on each. So `tickets[k].title` is one message to the
entry, and a subscription to it is a subscription to the title.

Today: `tickets[k].body` is compiled as a `read` sent to the file, with the view applied in the
program that asked (`kanban/bv/.opre-build/model/tickets.bv.build/build.mjs`), and opre's File
answers `$sub` on `read` only (`opre/file.mjs`).

To settle first: where a typed file's views run. opre's File holds text, and a view is compiled
into the program that names the type (open in the note).

Expect: a read and a `$sub` of a view through `File[C]` and a `Dir[C]` entry, and a write through a
view's `set`, each one message to the entry.
