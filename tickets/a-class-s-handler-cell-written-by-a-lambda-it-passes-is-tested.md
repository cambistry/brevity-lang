---
title: A class's handler cell written by a lambda it passes is tested
---

A follow-up of `a-body-s-cell-written-by-a-function-it-passes-fails-on-erlang-and-rust`. The
same shape in a class's handler, the lambda given to one of the file's functions:

```
fire! = (f () => ()) -> { f() }
K = () -> *{
  @go! = {
    m *Integer = 0
    fire!(() -> { m <- 7 })
    return m
  }
}
kk = K()
@inClass! = { return kk.go!() }
```

Want: `inClass!` replies `7` on every target. On the cell branch (without
`a-class-s-writing-lambda-given-to-the-file-s-function-errors`) js and erlang reply
`ex: { inClass!: error }`, rust `re: 0`. It needs both branches: once both land, run it, fix what
fails, and add it to `__tests__/functions/body_cell_written_by_a_passed_function.test.js`.
