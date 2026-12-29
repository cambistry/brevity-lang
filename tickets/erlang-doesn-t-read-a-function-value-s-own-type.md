---
created: 2026-12-29
---
# Fix: erlang doesn't read a function value's own type

Problem: each function value goes out as Text, its address escaped. js is right.

```brevity
g5 = () -> 5
one = (n Integer) -> n
both = (x Anything) -> { return x, k: x }
held *(() -> (Anything)) = &g5
@typed = { k () -> (Anything) = &g5; return k }
@cell = { return held }
@forwarded = {
  l = (b Anything) -> { return ...both(b) }
  return ...l(&one)
}
```

Problem: a class's lambda held as `Anything` fails its `as`: an error on erlang, `5` on js and rust.

```brevity
take = (v Anything) -> v
C = () -> *{
  @x = {
    g = take((k Integer) -> k + 1)
    h = g as (Integer) -> (Integer)
    return h(4)
  }
}
@x = { c = C(); return c.x() }
```

## Expect

1. **The tag is read as the program runs from its table of function values** (`ast.arms`, each row's `ty`, and
   each declared function's `valueTy`), by the value's address, a rooted instance's by its class's row. The
   tree's tag is `{ kind: 'fn', tag, members }` (src/slot_tags.js): js reads the value's own; erlang
   holds the value as its address and reads `members` off it. `@typed` and `@cell` reply `ty: ['%f', { re: ['Integer'], writes: false }]`, `@forwarded` each slot `one`'s signature.
2. **`@x` replies `5`,** capturing a param and through the class's own function too. The class sends its lambda
   at its own path (`:x:@0`); compare how a file's lambda's `$as` is answered (`bv_fn_op_`,
   `bv_rooted_send_`).

Tests: a runtime test of each on every target, beside `__tests__/cam/instance_function_values.test.js`.

## Merged from

- `erlang-and-rust-read-a-function-value-s-own-tag`
- `a-function-value-in-a-slot-declared-wider-goes-out-untagged`
- `erlang-and-rust-a-function-value-forwarded-through-a-lambda-s-anything-slots-is-text`
- `erlang-a-class-s-lambda-held-as-anything-fails-its-as`

Each holds its own history, probes and send-backs. What is listed above was rechecked on `main`
(6e6837d42, 2026-12-29), but where it says otherwise.
