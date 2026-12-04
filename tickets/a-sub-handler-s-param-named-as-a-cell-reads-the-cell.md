---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/92a34919dee1cb6e685535c444f3e7a642bb6fa3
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

## Decision (2026-12-02, the user)

The local context wins: a lambda's param shadows a cell of the file (or any enclosing name) of
the same name inside the lambda. "The param blocks the view of the closure." A read of the name
there is the param, on every target.
