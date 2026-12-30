---
created: 2026-12-29
---
# Fix: a bind narrowing an Actor to its class errors at run time

Found working `a-reply-held-whole-is-typed-by-what-its-source-says` (2026-12-29), on `main` too (1dcb33de6),
every target.

Problem: a typed bind of a name typed `Actor` to the class of the actor it holds lowers to an `AsExpr`
asking the actor (`ask: 'actor'`, src/as_check.js), and the actor doesn't answer `$as` for its own
class: the handler replies an error.

```brevity
@Box = (n Integer) -> *{
  @get = () -> { return n }
}
@typed = {
  a Actor = @Box(2)
  b @Box = a            \ asked `$as :Box`: `ex: { typed: 'error' }`
  return b.get()
}
@bound = {
  a Actor = @Box(2)
  b = a as @Box         \ the same bind (`as` a class, parsed on t/every-name-and-call-has-its-type)
  return b.get()
}
```

`(a as @Box).get()`, a coercion in place, isn't asked: it sends, and replies.

Expect: an actor answers `$as` for its own class and each it descends from, replying itself, so both
reply `2` on every target. Decided once, in the front end (notes/codegen-decides-nothing-2026-12-22.md,
rule 3): an implicit `as` clause per class, say, not a runtime branch per target.

Tests: a runtime test of both binds, every target; with
`__tests__/types/a_send_needs_a_shape.test.js` taking the bound form.

## Closed (2026-12-29)

Merged into `a-held-actor-isn-t-asked-for-the-type-wanted`.
