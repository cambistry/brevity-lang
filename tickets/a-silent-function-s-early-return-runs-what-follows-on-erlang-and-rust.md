---
created: 2026-12-28
---
# Fix: a silent function's early return runs what follows, on Erlang and Rust

Found probing `a-body-s-trailing-statement-as-its-value-is-decided-once`; the same on `main`.

Problem:

```brevity
n *Integer = 0
@early. = (c Boolean) -> {
  if (c) { return }
  n <- n + 1
}
@count = { n }
```

`early.(true)` then `count` (JS is right; Erlang and Rust are wrong):

| Target | `early.(true)` | `count` |
|---|---|---|
| JS | no reply | `re: 0` |
| Erlang | `re: []` sent | `re: 1` |
| Rust | no reply | `re: 1` |

The `return` in a silent function exits nothing on Erlang and Rust: the write after it runs, and
Erlang also sends an empty reply, which a silent function never gives
(notes/a-silent-tail-2026-12-28.md, 3).

Expect: on every target the `return` ends the call: no reply, and `count` replies `0`. Where the
early exit is decided is the front end's (notes/codegen-decides-nothing-2026-12-22.md): check how a
replying function's guard is lowered and lower the silent one's the same way, rather than patching
each target.

## Closed (2026-12-29)

Merged into `each-target-decides-where-a-body-ends`.
