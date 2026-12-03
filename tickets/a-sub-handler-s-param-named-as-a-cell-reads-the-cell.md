---
created: 2026-12-01
---
# Fix: a sub handler's param named as a cell reads the cell

Found building `the-board-s-terminal-views-and-keys` (js, through opre); not yet reduced to a
test of its own. With a file cell `columns *List[Column]`, this handler set `width` to the cell's
List, not to the Integer the subscription passed:

```brevity
sub Terminal.size, (columns: Integer, rows: Integer) {
  width <- columns
  height <- rows
}
```

A later `fits(width, …)` failed `as Integer: got List`. Renaming the cell made it right. A
param's names are the service's (`Terminal.size` replies `columns:` and `rows:`), so a file
can't always avoid them.

Want: a lambda's param is what its name reads inside the lambda, whatever cell of the file has
that name, or the clash is a compile error naming both; decided, then tested on js, erlang and
rust.

## Blocked

Waits on a decision (asked 2026-12-02): a lambda param named as a file cell.

- **A. The param shadows the cell** inside the lambda. A subscription's param names are the
  service's (`Terminal.size` gives `columns:`), so a file can't always pick them.
- **B. A compile error naming both**, as a local re-bound in a function already is
  ("Cannot re-bind 'x' inside a function — it's bound in the enclosing scope").

Leaning A, for params only: a local's name is the writer's to choose, a param's often isn't.
Nothing is done yet (no worktree). Next: a test on js, erlang and rust of the decided form,
then the fix in name resolution.
