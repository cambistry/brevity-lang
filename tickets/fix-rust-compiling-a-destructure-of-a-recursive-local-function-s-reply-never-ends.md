---
created: 2026-12-29
---
# Fix: rust: compiling a destructure of a recursive local function's reply never ends

Found readying `retire-the-reply-shape-matrix-for-targeted-tests` (2026-12-29), whose runtime case
for the harvested read "a recursive local function replying several values" fails to build on
rust, and with it every other case in its script. The same on `main` (5af0c8b46).

Problem: rust's compile throws `RangeError: Maximum call stack size exceeded`: 
`genRustDestructureAssign` and `genRustDestructureAssignBody` (src/codegen/rust/statements.js
1229, 1352) call each other without end.

```brevity
@span = (n Integer) -> {
  span = (k Integer) -> {
    if k <= 1 { return (1, 1) }
    lo, hi = span(k - 1)
    return (lo, hi + k)
  }
  x, y = span(n)
  return (x, y)
}
```

js and the front end compile it; `op: { span: 4 }` on js replies `re: [1, 10], ty: ['Integer', 'Integer']`.

Expect: rust compiles it and replies the same. The runtime case is
`retire-the-reply-shape-matrix-for-targeted-tests`'s `__tests__/types/reply_harvested_reads.test.js`.

## Closed (2026-12-29)

Merged into `rust-fails-two-of-the-reply-shape-tests`.
