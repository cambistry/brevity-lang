---
created: 2026-11-20
---
# Fix: a parent's body reads a redeclared cell before the subclass declares it

Rule (LANGUAGE_OVERVIEW, "Actors with a `new`"): a path from a parent's constructor body, run at
the `super` line, to a cell declared below that line is a compile error. `1b60a75c` enforces it
through overrides, call chains and multiple parents (`__tests__/classes/construction_order.test.js`).

Today: the direct case compiles. The parent's body reads its own cell, which the subclass
redeclares below the line (late-bound, so the read lands on the subclass's cell):

```brevity
Base = *{
  label Text = "base"
  size Integer = Text.size(label)
  @size = () -> size
}
Sub = Base ^ *{
  super()
  label = "hello!"
}
```

Also with no explicit `super`, where the parent runs first:

```brevity
Sub = Base ^ *{
  label = "hello!"
}
```

Both compile (js, checked 2026-11-30); `Sub().size()` replies `ex: {go: "error"}` at run time.
With `label` redeclared above `super()` it replies 6
(`__tests__/classes/subclass_runtime.test.js`).

Done when both are compile errors naming `label` and the parent's body, worded like the existing
construction-order errors, with tests in `construction_order.test.js`.
