# A destructure in an actor's body binds cells — 2026-12-05

From `a-destructure-at-file-level-binds-cells`.

## Decision

A destructure at the top of a file binds each name as a cell, as `a = f()` does there:

```brevity
f = (k Integer) -> { return k, n: k + 1 }
a Integer, n: Integer = f(1)
[x Integer, y Integer] = [10, 20]
```

The value is evaluated once, as the actor is made. Each name is a cell of its own, written and
read as any cell is. A core type's functions destructured (`map, filter = List`) and an actor's
entry (`[k] = …`) keep their own meanings.

## How it lowers

The value is held in a hidden cell; each cell is set from a private function of the actor that
takes that value apart as a function's body would and replies with its one name. A local of the
body would end at the first cell set on rust, which builds each run of a body's locals with the
one cell it sets.

## Open

- A class's body goes through the same parser path, but is untested there.
