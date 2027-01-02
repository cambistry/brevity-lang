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

## Done

Commit f6bbec849 on `t/fix-js-and-erlang-refuse-a-cell-declared-in-a-loop-s-body`.

- **Cause:**
  - js `genWhileBody` and erlang `genWhileStatement` had no `RefDecl` case. A function's body has one in each.
  - rust built the ticket's example. It failed to build a function value in the loop reading the loop's cell (`cannot find value j`). It chose which captures to read in place from `G.ctx.refNames`, a body's top-level cells only. So it stored a loop's cell as a captured value of a name never bound.
- **Fix:**
  - js and erlang make the cell in a loop's body as in a function's: a js `cellBox`, an erlang `put`.
  - rust reads the front end's capture (src/captures.js, `by: 'cell'`) to keep a cell in place, and lists those cells as its arm's. This replaces its own per-codegen copy of that rule, `refNames`, for captures.
- **Not the same bug:** a cell in an `if` block's statements already replies the same on every target.
- **Tests:** `keywords/cell_in_a_loop.test.js`, on every target: set anew each time round, a loop that doesn't run, an inner loop's cell, and a function value reading the loop's cell.

### Probed

| Case | js | erlang | rust |
|---|---|---|---|
| `cellInLoop(3)`, main / branch | refused / 12 | refused / 12 | 12 |
| `cellInLoop(0)`, `nested(3)`, branch | 0, 10 | 0, 10 | 0, 10 |
| `read(3)` (a lambda reading the loop's cell), its sum written to `t`, branch before the rust change | `[60]` (`fix-js-replies-a-value-catch-s-value-wrapped-in-a-list`'s bug) | 60 | doesn't build |
| `read(3)`, its sum bound first (the test's form), branch | 60 | 60 | 60 |
| a lambda reading a cell declared outside the loop, or with no loop, branch | not probed | not probed | 60, 31 |
| a cell in an `if` block, branch | 6, 0 | 6, 0 | 6, 0 |
| tests: the new test on 4 targets; js; erlang; rust | 16; 5140; 5140; 5140 passed, shuffled | | |
