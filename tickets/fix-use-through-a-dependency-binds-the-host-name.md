---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/f44726610263e158fbc31938ab2b3f4ef2327549
---
# Fix: `use Board::Column` after `use Board = "./board"` binds the host name `Board`

Problem: the pair compiles, but `Column` is bound to the type of a host name `Board`, not of the
dependency `./board`. Built under opre (js), the type keys are:

    _bv_type_keys = { "Column": "Board:Column", "Board::Column": "./board:Column" }

so a value `./board` replies with (tagged `./board:Column`) doesn't match `Column`. In the board's
view (`kanban/bv/__main__.bv`) it hangs: the screen stays blank, and
`kanban/bv/__tests__/view.test.js` never finishes. Without the `use Board = "./board"` line,
`use Board::Column` fails as an unknown host name, so the first line is what lets it compile.

    use Board = "./board"
    use Board::Column
    @n = { cs List[Column] = Board.columns(); c Column = cs[0]; return c.slug }

Expected: one of
- `Board` in a `use` source names the dependency bound above, so `Column` is `./board:Column`; or
- it's a compile error, if a `use` source never reaches a local binding
  (`use-as-binding-2026-11-18.md`: "The right side resolves in the host").

Which is the rule is open in `investigate-use-from`, which leans to the first. Either way, never
a binding to a type the program can't receive.

Meanwhile the view writes `Board::Column` and `Tickets::Ticket` in full, which works.

Find: where a `use` source's head is resolved (`src/parser.js`, the `use` statement and the
`::` source path), and what else resolves a head as a host name when a `use` binding of that name
exists.
