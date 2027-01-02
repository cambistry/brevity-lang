---
created: 2026-12-29
branch: t/fix-js-refuses-a-value-catch-bound-in-a-loop-s-body
---
# Fix: js refuses a value catch bound in a loop's body

Problem:

```brevity
@inLoop = (c Integer) -> {
  t *Integer = 0
  i *Integer = 0
  repeat while (i < c) {
    i <- i + 1
    v Integer = catch #a {
      h = (j Integer) -> j * 3
      if (i == 2) #a(0)
      w = h(i)
      w
    }
    t <- t + v
  }
  return t
}
```

js refuses it, "Unknown expression type: CatchExpr", on `main` (a2e511fa6) and on
`t/a-body-ends-alike-on-every-target`: its loop body's code has no case for a `catch` taken as a
value. On that branch erlang and rust reply `12` (`main`'s erlang fails as it runs, rust `12`). Found
reviewing `fix-a-catch-s-body-has-less-code-than-a-body-on-every-target`.

Expect: `inLoop(3)` replies `re: 12, ty: 'Integer'` on every target; a value `catch` stands in a
loop's body as it does in a function's. A runtime test, every target.
