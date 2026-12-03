---
created: 2026-12-02
---
# Fix: js sends `ty: null` for a remote reply bound without a type inside a nested block

In `kanban/bv/__main__.bv`, `make!` binds `created = Process.today` at its top level and passes
it to `Tickets.make!`: the message's ty is `["Text","Text","Text"]`. `rejectKey!` binds the
same `today = Process.today` inside `if k == "enter" { … if … { … } }` and passes it to
`Tickets.reject!(slug, today, reason)`: the ty is `["Text",null,"Text"]`, and the tickets actor
answers `{"reject!":"unhandled"}`. Annotating (`today Text = Process.today`) works around it.

The same un-annotated binding should send the reply's runtime ty wherever it's bound (or, if
the type can't be known, fail at compile time, not ship a null). Repro: the bv view test "a
card dropped from Review into reJected…" with the annotation dropped.
