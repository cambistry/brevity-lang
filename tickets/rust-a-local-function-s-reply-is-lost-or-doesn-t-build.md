---
created: 2026-12-29
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-local-function-s-reply-is-lost-or-doesn-t-build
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

## Done

On `t/a-call-used-as-a-value-is-its-one-value`, this child's commit, above
`in-the-page-a-call-isn-t-its-value`'s. All in rust's codegen, js and erlang right already.

1. **A `??`'s value is read into its own type** where that's a native one (`m ?? 4`, a BigInt), at the
   `??` itself, flagged `CONVERTED` as a typed call through a function value is: one path for every slot
   (the function's whole value, its `return`, arithmetic, a param's, a capture's). `givesValue`, the Text
   join and the condition read it as a Value only when it's left one. The draw-on branch's code-text
   regex in `toJsonValue` isn't taken.
2. **A destructure's inlined function replies by its `Reply`** as by its `Return` (`f = () -> (5, 6)`).
3. **A body of nothing bound replies the empty tuple** (`...f()` of `() -> ()`), not no binding.
4. **A function is inlined at its calls only when its value is its one expression** (`oneExpr`, one rule
   for a nested function, a function arg and a `&name` of one). A nested one of statements was inlined as
   its implicit return, which it hasn't, giving `Value::Null` (`@twice`'s `[]`); it's called through its
   value.

`return g()` of `g = () -> ()` stays refused.

Tests: `__tests__/functions/local_function_reply.test.js`, every target (the draw-on branch's
`pick(n), pick(n) + 1` folded into `@element`).

### Probed

Run on rust; `main` as the ticket's head says. js and erlang gave each value on both.

| Shape | main | branch |
|---|---|---|
| `@tuple` | "a 'Reply' statement … has no code" | 11 |
| `@empty` | doesn't build, `asraw1_r` | `[]` |
| `@twice` | `[]` | `[1, {k: "a"}]` |
| `@fallback`, `@element`, `@whole`, `@nullable`, `@captured` | E0308 | 1, 5, 9, 4, 7 |
| `@element`'s `pick(n) + 1` | E0308 | 6 |
