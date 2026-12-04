---
created: 2026-12-04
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
