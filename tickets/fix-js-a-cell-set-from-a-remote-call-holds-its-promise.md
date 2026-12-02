---
created: 2026-12-02
---
# Fix: js sets a cell from a remote call to the call's promise

Found in `the-board-grabs-drops-and-moves-a-card`, in `kanban/bv/__main__.bv`:

    board <- Carry.placed(board, grabbed, col, to)

compiles to `this.#b_board = this.#send([…], "placed", "./carry", …)`: not awaited, and the
reply never taken, so the cell holds a promise. Bound first (`cs List[Board::Column] =
Carry.placed(…)`, then `board <- cs`), it's right. It compiles silently, so the view only
failed at the next read.

Done when: `cell <- Remote.f(…)` sets the cell to the reply's value on every target (a test),
and the full suite is green.
