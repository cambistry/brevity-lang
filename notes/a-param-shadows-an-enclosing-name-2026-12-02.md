# A param shadows an enclosing name — 2026-12-02

Decided in discussion (the user): "the local context wins. The param blocks the view of the
closure."

## Rule

- Inside a function, lambda or `sub` handler, a param's name reads the param, whatever an
  enclosing scope holds under that name: a cell of the file, a local of an enclosing function.
  Outside it, the name is what it was.
- This is a param's rule only. A local bound in a function still may not re-bind a name its
  enclosing scope binds ("Cannot re-bind 'x' inside a function — it's bound in the enclosing
  scope, so use a new name").

## Why

- A param's names are often not the writer's to choose. A subscription's handler takes the
  names its service replies with (`sub Terminal.size, (columns: Integer, rows: Integer)`), and a
  file may well have a cell of one of them. An error would force renaming the cell.
- A local's name is the writer's own, so a clash there is more likely a slip than a choice.

## Implemented

The parser reads a param's name as a local in its function's scope, not as a cell around it.
Each target's `sub` handler generates its body with its params' names out of the actor's cell
names (a named function's and a lambda's already did), and validation reads the handler's body
with its params in scope.
