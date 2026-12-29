---
created: 2026-12-20
---
# Fix: a function signature mismatch names the line after its binding

Found working `a-lambda-in-a-cell-of-a-higher-order-function-type-is-refused` (2026-12-20), on
`main` (165220cf9) and that branch alike.

Problem:

```brevity
x Integer = 1

h *(Integer) -> (Integer) = (x Integer) : Text -> "a"
y Integer = 2
```

is refused, as it should be, but with "function signature mismatch: … (line 4)": the line of the
token after the binding, not the binding's (3). A one-line source says line 2. The check runs in
`src/parser.js` once the value is parsed (`checkFunctionSignature`, from the binding's `typeName`),
so the line appended is wherever parsing stands.

Expect: the binding's own line, with a test.
