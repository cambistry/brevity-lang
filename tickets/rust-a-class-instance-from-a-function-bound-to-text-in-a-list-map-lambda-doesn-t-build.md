---
created: 2026-12-19
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-class-instance-from-a-function-bound-to-text-in-a-list-map-lambda-doesn-t-build
---
# Rust: a class's instance from a function, bound to Text in a `List.map` lambda, doesn't build

Follow-up of `an-actor-returned-by-a-function-and-bound-to-text-isn-t-asked` (accepted
2026-12-19). That branch asks a class here's instance a function returned, bound typed, in a
handler, a lambda (`f = () -> {…}`) and a class's function. In a `List.map` lambda rust doesn't
build:

```brevity
One = *() -->
  as Text = () -> "one"
end One
mkOne = () -> One()
@mapped = {
  return List.map([1], (i Integer) -> {
    o = mkOne()
    t Text = o
    return t
  })
}
```

js and erlang reply `"one"`; rust E0308 at `let asraw5_t: String = o`. The same after
`p One = o; t Text = p`. A File returned by a function, in the same place, builds and replies.

## Want

- `mapped` replies `"one"` on every target, with a runtime test; also after `p One = o`.

## Done

- rust (src/codegen/rust/expressions.js, a lambda's body inlined in a List function): a typed bind
  of a name holding an instance of a class here (`t Text = o`, `o = mkOne()`) goes through the
  body's bind, as an address's does, so the instance is asked (`$as`). It bound the instance's
  handle to a `String` (E0308).
- Test, `keywords/self_as.test.js`, beside the parent's: `returnedInMap`, `ownTypeInMap`
  (`p One = o; t Text = p`), `returnedInFilter`, `returnedInClassMap` (a class's function's
  `List.map`). Green on js, erlang, rust and browser; js project green (389 suites).

### Probed

Scratch test, then the test itself, on the branch and on `main` 165220cf9 (scratch worktree).

| shape | `main` js / erlang / rust | branch, all three |
|---|---|---|
| `List.map` lambda, `t Text = o; return t` (the ticket's) | `"one"` / `"one"` / E0308 | `re: "one"`, `ty: ['%t','List','Text']` |
| the same after `p One = o; t Text = p` | `"one"` / `"one"` / E0308 | the same |
| the lambda's tail `t` | `"one"` / `"one"` / E0308 | the same |
| `List.filter` lambda, `t == "one"` | `[1, 2]` / `[1, 2]` / E0308 | `[1, 2]` |
| `List.find` lambda | 1 / 1 / E0308 | 1 |
| `List.map` in a class's function | `"one"` / `"one"` / E0308 | `"one"` |

Not probed: a reducing List function (`List` has no `fold` or `reduce`).
