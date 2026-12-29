---
created: 2026-12-20
---
# Fix: A file-level writer written as an expression, replying a writer's call, is refused

Found working `a-local-function-written-as-an-expression-that-writes-needn-t-be-named-bang`
(2026-12-20), on `main` (89d550377).

Problem:

```brevity
c *Integer = 0
bump! = (x Integer) -> { c <- x }
f! = () -> bump!(1)
@h! = { return f!() }
```

Refused: "'f!' returns self, so a final value is discarded: declare its type, '(…) : T', to return
it". The braced form, `f! = () -> { bump!(1) }`, compiles (its last line a statement, the function
replying self), and so does a local `g! = () -> bump!(1)` on that ticket's branch. A file-level
expression body reaches the writer's tail rule as a value (src/parser.js `namedClause` and the
writer settle pass, src/writer_body.js `settleTail`), a local one as its braced body's one line.

Expect: the one rule for both: an expression body of a `!` function is settled as a braced body of
that one line, at file level and in a body alike. Compile tests for each, and the reply on every
target.

## Closed (2026-12-29)

Merged into `a-form-is-refused-in-one-place-and-taken-in-another`.
