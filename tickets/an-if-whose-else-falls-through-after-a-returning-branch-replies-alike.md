---
created: 2026-12-28
---
# Fix: an `if` whose `else` falls through, beside a branch that returns, replies differently per target

From the third review of `a-body-s-trailing-statement-as-its-value-is-decided-once`. The same on `main`.

Problem:

```brevity
@go = (c Boolean) -> { if (c) { return 1 } else { x = 2 } }
```

`go(false)`: js replies `2`; rust `[]`; erlang doesn't compile ("An if block can't hold a Return
statement").

Expect: falling through the `else`, the body ends on a statement: it replies `()`, as past a lone
`if` (notes/a-silent-tail-2026-12-28.md, 8), decided in the front end.

## Closed (2026-12-29)

Merged into `each-target-decides-where-a-body-ends`.
