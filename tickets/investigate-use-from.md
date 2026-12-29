---
created: 2026-12-02
---
# Investigate: `use` naming its source with `from`, not `=`

Proposal: `notes/use-from-2026-12-02.md`. Nothing is decided.

Today: `use Board = "./board"`, `use :Column = "./board"`, `use d Div = HTML::div`
(`use-as-binding-2026-11-18.md`). The `=` reads as an ordinary binding, but its right side
resolves in the host, never in lexical scope.

Expect: not decided. Proposed:

    use Board from "./board"
    use :Column, :Ticket from "./board"
    use d Div from HTML::div
    use Board::Column

Meanwhile (decided): a file that uses a dependency whole writes `Board::Column` where it's
used, not a second `use` of the same path. `kanban/bv/__main__.bv` does so.

Problem: (its own ticket) reaching through the whole (`use Board::Column` after
`use Board = "./board"`) compiles but binds the host name `Board` and hangs the board:
`fix-use-through-a-dependency-binds-the-host-name`.

Find:
- Whether `from` reads better across the `use` forms in tests, `kanban/bv`, `docs/` and the
  language docs, including `as` claims, typed values (`use n Integer from size`) and inner scopes.
- Whether `from` can be a keyword only inside `use`, leaving `Text.from` and `List.from` alone.
- How it sits with nested destructuring: `use (:Column) = Board from "./board"` for the whole and
  its parts in one statement. The left side must stay a pattern: `use Board, :Column from …` is a
  destructure list, not "the whole and some parts".
- Reaching through an earlier `use` (`use Board::Column`) works today but the 2026-11-18 note says
  a source always resolves in the host. Whether to write that down as the rule.

Done when: a recommendation is written into the note for the user to decide.
