---
title: A body's cell written by a local function passed by reference is tested
---

A follow-up of `a-body-s-cell-written-by-a-function-it-passes-fails-on-erlang-and-rust`, whose
`1` case needs `a-body-s-writing-local-function-passed-by-reference` (`&g!` to a `=>` param):

```
fire! = (f () => ()) -> { f() }
@refCell! = {
  m *Integer = 0
  f! = { m <- 1 }
  fire!(&f!)
  return m
}
```

Want: `refCell!` replies `1` on every target. Once both branches land, run it, fix what fails,
and add it to `__tests__/functions/body_cell_written_by_a_passed_function.test.js`.
