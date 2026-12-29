---
created: 2026-12-29
---
# Fix: rust doesn't read a function value's own type

Problem: js is right for each.

```brevity
g5 = () -> 5
one = (n Integer) -> n
both = (x Anything) -> { return x, k: x }
held *(() -> (Anything)) = &g5
C = () -> *{ @pass = (f () -> (Anything)) -> { return f } }
c = C()
@inClass = { return c.pass(&g5) }
@typed = { k () -> (Anything) = &g5; return k }
@cell = { return held }
@forwarded = {
  l = (b Anything) -> { return ...both(b) }
  return ...l(&one)
}
```

| | rust |
|---|---|
| `typed`, `forwarded` | the address escaped, `Text` |
| `cell` | `re: [], ty: ['%t', 'List']` |
| `inClass` | the address, `ty: 'null'` |

## Expect

1. **The tag is read as the program runs from its table of function values** (`ast.arms`, each row's `ty`, and
   each declared function's `valueTy`), by the value's address, a rooted instance's by its class's row. The
   tree's tag is `{ kind: 'fn', tag, members }` (src/slot_tags.js): js reads the value's own; rust
   holds the value as its address and reads `members` off it.

Each replies `ty: ['%f', { re: ['Integer'], writes: false }]`, `forwarded` each slot `one`'s signature.

Tests: a runtime test of each on every target, beside `__tests__/cam/instance_function_values.test.js`.

## Merged from

- `erlang-and-rust-read-a-function-value-s-own-tag`
- `a-function-value-in-a-slot-declared-wider-goes-out-untagged`
- `erlang-and-rust-a-function-value-forwarded-through-a-lambda-s-anything-slots-is-text`

Each holds its own history, probes and send-backs. What is listed above was rechecked on `main`
(6e6837d42, 2026-12-29), but where it says otherwise.
