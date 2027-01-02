---
created: 2027-01-02
branch: t/fix-js-and-erlang-refuse-a-cell-declared-in-a-loop-s-body
---
# Fix: js and erlang refuse a cell declared in a loop's body

Found working `fix-js-refuses-a-value-catch-bound-in-a-loop-s-body` (2027-01-02).

Problem: on `main` (7f30009b5), a cell declared in a loop's body is refused as js and erlang compile it, "A loop body can't hold a RefDecl statement". Rust replies `12`.

```brevity
@cellInLoop = (c Integer) -> {
  t *Integer = 0
  i *Integer = 0
  repeat while (i < c) {
    i <- i + 1
    j *Integer = i
    j <- j * 2
    t <- t + j
  }
  return t
}
```

## Expect

`cellInLoop(3)` replies `re: 12, ty: 'Integer'` on every target: a loop's body holds what a function's body does. Tests: a runtime test, every target.
