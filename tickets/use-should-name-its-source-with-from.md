---
created: 2026-12-02
---
# `use` should name its source with `from`, not `=`

Design: `notes/use-from-2026-12-02.md`.

Today: `use Board = "./board"`, `use :Column = "./board"`, `use d Div = HTML::div`
(`use-as-binding-2026-11-18.md`). The `=` reads as an ordinary binding, but its right side
resolves in the host, never in lexical scope.

Probed 2026-12-02 (js, under opre): after `use Board = "./board"`, `use Board::Column` binds the
type `Column` from `./board`; without the first line it fails as an unknown host name `Board`. The
2026-11-18 note says a source always resolves in the host, so this works but isn't written down.

Want:

    use Board from "./board"
    use :Column, :Ticket from "./board"
    use d Div from HTML::div
    use Svc from "svc.bv" as { n () -> (Integer) }
    use Board::Column

- `from` replaces `=` in every `use` statement. `use x = y` is an ordinary parse error, with no
  message of its own.
- `from` is a keyword only inside a `use` statement: `Text.from`, `List.from` and any other name
  `from` are unaffected.
- The shorthands (`use HTML`, `use HTML::div`) and `use("…")` in value position are unchanged.
- A source may start from a dependency bound above (`use Board::Column`), with a test.
- The left side is one binding or one destructure: `use Board, :Column from …` is an error.

Tasks: every `use … =` in `__tests__/`, `kanban/bv/`, `docs/`, `LANGUAGE_OVERVIEW.md` and
`LANGUAGE_FEATURES.md`. `kanban/bv` imports `Column` and `Ticket` as `use :Column = "./board"` after
`use Board = "./board"`; those become `use Board::Column`.

Done when no source uses `use … =`, the language docs show `from`, and the full suite is green.
