---
created: 2026-12-28
---
# Rust: an unused `over`'s function with a guard `return` compiles

From the third review of `a-body-s-trailing-statement-as-its-value-is-decided-once`, which fixed the
same on js and erlang.

```brevity
@go = {
  over([1, 2]) (a Integer) -> { if (a == 1) { return }; x = a }
  return 1
}
```

Rust refuses it in codegen. An `over` standing as a statement (`unused`, src/validate.js) runs its
function for its effects; a bare `return` in it ends that element's run (`continue`).
