---
created: 2026-12-04
commit: https://github.com/cambistry/brevity-lang/commit/397fe667d53559ab9e57c3a222307fa174da7673
---
# Fix: a class writer's reply written straight to a cell doesn't build (rust)

Found benchmarking `optimisation-flatten-single-construction-classes-on-rust`:

```brevity
Counter = *(start Integer) -> {
  n *Integer = start
  @bump! = (by Integer) : Integer -> {
    n <- n + by
    n
  }
}
c = Counter(0)
@run! = () -> {
  last *Integer = 0
  last <- c.bump!(1)
  return last
}
```

rustc: `mismatched types: expected BigInt, found Value` at the `child_counter_dispatch_at(…, "bump!", …)`
call written into `last`. Bound first (`got Integer = c.bump!(1)` then `last <- got`) it builds
and runs. js and erlang run it as written.

Test on js, erlang and rust: a class method's reply, of a scalar type, written to a cell.

## Cause

The program as written above builds and runs: the failure needs the write in a body of writes
alone, as the benchmark's loop was (`repeat until … { last <- c.bump!(1); i <- i + 1 }`).
`src/as_check.js` binds a call's reply before a write (`cell <- c.f()`) in each statement list
it lowers, and lowered only lists holding one of its `STATEMENTS`, which lacked `SetStatement`.
A body with a bind in it was lowered; a loop of writes wasn't, and rust wrote the reply's
`Value` as a `BigInt`. With `SetStatement` among them, a list of writes is lowered too.

Since `optimisation-flatten-single-construction-classes-on-rust` landed, a class built once is
flattened and its call is the actor's own: the test builds one class twice (an instance) and
one once (flattened).
