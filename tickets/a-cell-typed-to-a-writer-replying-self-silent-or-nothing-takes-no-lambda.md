---
created: 2026-12-22
---
# Fix: A cell typed to a writer replying self, nothing or no reply takes no lambda

Follow-up of `a-cell-of-a-writing-function-type-takes-no-lambda` (its review's step 3, 2026-12-20).

Problem: a param of each of these types takes a lambda; a cell doesn't, on that ticket's branch and
`main`:

```brevity
c *Integer = 0
cs *() => self = () -> { c <- 1 }
cd *() => . = () -> { c <- 1 }
cu *() => () = () -> { c <- 1 }
```

Three faults, one a form (src/parser.js):

- `=> self`: "Function signature requires explicit return annotation". `checkFunctionSignature` (via
  `parseTypedAssign`) builds the literal's profile with `getFunctionLiteralSignature`, which demands
  a reply type. A literal with none, given to a slot replying self, should have the reply the slot
  says.
- `=> .`: "'=>' is only for signatures — a function body's arrow is '->'". The declaration reads
  `() => .` as a lambda (`parseFunctionLiteralNode`), not as the cell's type: its type-or-value
  lookahead misses a `.` reply.
- `=> ()`: "Expected type name, got end of input", from the `typeOnly` re-parse (`parseOnce`) of
  the type's rendered text: an empty reply is likely rendered as nothing.

## Expect

Each cell takes a writing lambda and is called through, on every target (runtime tests beside
`functions/writing_function_slots.test.js`), with a `->` form of each where one exists still
refusing a writer.

## Closed (2026-12-29)

Merged into `a-form-is-refused-in-one-place-and-taken-in-another`.
