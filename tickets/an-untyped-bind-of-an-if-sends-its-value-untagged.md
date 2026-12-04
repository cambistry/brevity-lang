---
created: 2026-12-03
commit: https://github.com/cambistry/brevity-lang/commit/27ba1c595157be3c15b0510a13bdbc89d3950efa
---
# Fix: an untyped bind of an `if` goes to another actor untyped (js)

Found building `the-bv-board-drags-a-card-with-the-mouse`. In `kanban/bv/__main__.bv`:

```brevity
to = if x <= 0 and left > 0 { left - 1 } else if x >= width - 1 and left + n < total { left + n } else { columnAtX(x) }
cs List[Board::Column] = Carry.placed(board, grabbed, to, row, among)
```

`Carry.placed` (`kanban/bv/view/carry.bv`, `to Integer`) answers `{ placed: 'unhandled' }`: every
branch is an Integer, but the bind stays untyped, so the call goes without the arg's type and
the callee refuses it. `to Integer = …` works. Per
`notes/untyped-binds-take-their-value-s-type-2026-12-02.md`, an `if` whose branches share a type
should give the bind that type.

Test on js, erlang and rust: an untyped bind of such an `if`, passed to another actor's typed
param, and replied.
