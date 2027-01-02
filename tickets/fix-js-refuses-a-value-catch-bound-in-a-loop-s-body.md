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

## Done

Commit e35b37012 on `t/fix-js-refuses-a-value-catch-bound-in-a-loop-s-body`.

- **On `main` now:** erlang and rust reply `12` to the ticket's example, and js refuses it.
- **Wider:** rust doesn't build a value `catch` in a loop whose block's value is a cell read (`i`). In a function's body the same compiles and replies.
- **Cause:**
  - js has three body emitters, a function's, a handler's locals and a loop's (`genWhileBody`). Only the first two bind a value `catch`.
  - rust: `rustBindValue` rendered a bind's `catch` with no type, where an `if` gets the bind's. A cell read, a `Value` in a loop (`self.refs`), was left one.
- **Fix:**
  - js `genWhileBody` binds a value `catch` as `functionBodyLine` does.
  - rust `rustBindValue` passes the bind's type to `genRustValueCatchExpr`, which reads each value into it.
- **Tests:** `keywords/catch_in_a_loop.test.js`, on every target: the ticket's example, a loop that doesn't run, and two catches in one body, one replying a cell.
- **Filed:** `fix-js-and-erlang-refuse-a-cell-declared-in-a-loop-s-body` (Exterminate), met on the way: js and erlang refuse a cell declared in a loop's body, and rust replies.

### Probed

| Case | js | erlang | rust |
|---|---|---|---|
| `inLoop(3)`, main / branch | refused / 12 | 12 | 12 |
| `inLoop(0)`, branch | 0 | 0 | 0 |
| `twice(3)` (two catches, one replying a cell), main / branch | not probed / 121 | not probed / 121 | doesn't build / 121 |
| a catch replying a cell outside a loop (`top`), main | 3, 10 | 3, 10 | 3, 10 |
| tests: catch tests on 4 targets; js; browser; dom; rust | 116; 5139; 5089; 792; 5139 passed, shuffled | | |
