---
created: 2026-12-28
---
# A silent function's lone `if` with a bare `return` compiles

From the third review of `a-body-s-trailing-statement-as-its-value-is-decided-once`. The same on `main`.

```brevity
@go. = (c Boolean) -> { if (c) { return } }
```

Erlang and rust refuse it in codegen ("An if block can't hold a Return statement"); js compiles
it. A silent function replies nothing on every path: its bare `return` ends the call.
