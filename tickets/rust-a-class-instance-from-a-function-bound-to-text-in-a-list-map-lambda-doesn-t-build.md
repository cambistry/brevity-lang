---
created: 2026-12-19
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
