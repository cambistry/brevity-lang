---
title: A body's cell written by a local function passed by reference is tested
---
# Fix: Erlang: a body's cell written by a local function passed by reference is an error

A follow-up of `a-body-s-cell-written-by-a-function-it-passes-fails-on-erlang-and-rust`, whose `1`
case needs `a-body-s-writing-local-function-passed-by-reference` (`&g!` to a `=>` param).

Problem: on erlang this shape replies `ex: error` (the review note below):

```
fire! = (f () => ()) -> { f() }
@refCell! = {
  m *Integer = 0
  f! = { m <- 1 }
  fire!(&f!)
  return m
}
```

Expect: `refCell!` replies `1` on every target. Once both branches land, run it, fix what fails, and
add it to `__tests__/functions/body_cell_written_by_a_passed_function.test.js`.

## Note from review of `a-body-s-cell-written-by-a-function-it-passes-fails-on-erlang-and-rust` (2026-12-21)

With that ticket and `a-body-s-writing-local-function-passed-by-reference` both on `main`, the shape
here still fails on erlang: `g! = () -> { m <- 1 }; fire!(&g!)` and the same with `g.` reply `ex:
error` (js and rust reply 1 and 12, rightly). The handler passes an Erlang `fun` (`G__w__1 = fun()
-> put(ref_m, 1) end`) in a `{bv_arg, …}` to `self_send(<<"~fire!">>…)`, which fails at runtime.
This needs an erlang codegen fix, not only a test.

## Closed (2026-12-29)

Merged into `a-body-s-cell-written-by-a-function-it-passes-fails-in-two-places`.
