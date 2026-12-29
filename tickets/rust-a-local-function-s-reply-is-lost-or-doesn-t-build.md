---
created: 2026-12-29
---
# Fix: rust loses a local function's reply, or doesn't build it

Problem: each is right on js and erlang, and not on rust. All are a local function inlined where it's
called.

```brevity
two = () -> { return 1, k: "a" }

@tuple = { f = () -> (5, 6); x, y = f(); return x + y }
\ expect 11; "a 'Reply' statement in a function inlined into a destructure has no code"

@empty = { f = () -> (); return ...f() }
\ expect []; doesn't build, "cannot find value `asraw1_r`"

@twice = {
  f = () -> {
    g = () -> {
      ...t = two()
      return ...t
    }
    return ...g()
  }
  return ...f()
}
\ expect [1, { k: 'a' }]; replies [], with the right ty

\ each of these: E0308, "expected BigInt, found Value"
@fallback = {                                                                \ expect 1
  c *Integer = 1
  g = () -> List.last([c]) ?? 0
  r Integer = g()
  return r
}
@element = (n Integer) -> {                                                  \ 5: expect 5
  pick = (m Integer) -> {
    xs List[Integer] = [m, 7]
    return xs[0] ?? 0
  }
  return pick(n)
}
@whole = (n Integer) -> { pick = (m Integer) -> [m, 7][5] ?? 9; return pick(n) }                      \ expect 9
@nullable = { pick = (m Integer | null) -> m ?? 4; return pick(null) }                                \ expect 4
@captured = (n Integer) -> { xs List[Integer] = [7]; pick = (i Integer) -> xs[i] ?? 0; return pick(0) }   \ expect 7
```

## Expect

1. **Each replies as js and erlang do.**
2. **A `??`'s value lands in an inlined function's typed slot converted to the slot's type,** by one path:
   the function's whole value, its `return`, a nullable param's default, a capture's.

`return f()` of a function replying `()` stays refused on every target: `()` is a tuple, and a tuple is
placed by `...` (notes/several-values-take-the-spread-2026-12-28.md, which supersedes the older ticket's
reason to accept it).

Tests: a runtime test of each on every target.

## Merged from

- `a-lambda-whose-value-is-a-tuple-replies-one-value`
- `a-return-of-a-call-replying-the-empty-tuple-is-refused`
- `a-lambda-s-reply-of-a-held-tuple-loses-its-value-at-its-tail-and-through-another-lambda`
- `rust-an-inlined-local-function-s-fallback-reply-is-bound-as-a-value`
- `rust-a-list-element-or-a-default-in-a-lambda-doesn-t-build`

Each holds its own history, probes and send-backs. What is listed above was rechecked on `main`
(6e6837d42, 2026-12-29), but where it says otherwise.

## Branches to draw on

Kept for whoever works this (the user, 2026-12-29). They are from before the tree restructure, so likely to
conflict: read them (`git diff main...origin/t/<slug>`) and take what holds, rather than rebasing. They are
deleted when this ticket lands, not before.

| Branch | Commit | Holds |
|---|---|---|
| `t/rust-a-list-element-or-a-default-in-a-lambda-doesn-t-build` | `e09e0a4dc482` | `__tests__/functions/function_from_list.test.js`, `src/codegen/rust/types.js` |
