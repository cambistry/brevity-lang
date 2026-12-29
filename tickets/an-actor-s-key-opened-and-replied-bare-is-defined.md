---
created: 2026-12-24
---
# Fix: an actor's key opened and replied bare is "not defined"

Problem: found probing `the-receiver-lookups-still-matching-one-type`; `main` has it too, on one
class:

```
Box = () -> *{
  @n *Integer = 1
}
f = (b Box) -> {
  :n = b
  return n
}
@go = { return f(Box()) }
```

fails "'n' is not defined". Bound first (`v Integer = n`, then `return v`) it compiles and replies.
`lowerActorKeys` (src/type_patterns.js) rewrites each later use of `n` to `b.n`; a reply's bare
name (`return n`) is held as a Reply field's name, not an Identifier, so it's missed.

Expect: a key opened from an actor replies as any local does, with a runtime test on every target.

## Closed (2026-12-29)

Merged into `a-name-is-taken-for-another-of-its-spelling`.
