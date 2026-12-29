---
created: 2026-12-28
---
# Fix: Erlang and Rust refuse a silent function's lone `if` with a bare `return`

From the third review of `a-body-s-trailing-statement-as-its-value-is-decided-once`. The same on `main`.

Problem:

```brevity
@go. = (c Boolean) -> { if (c) { return } }
```

Erlang and rust refuse it in codegen ("An if block can't hold a Return statement"); js compiles
it.

Expect: it compiles on every target. A silent function replies nothing on every path: its bare
`return` ends the call.

## Closed (2026-12-29)

Merged into `each-target-decides-where-a-body-ends`.
