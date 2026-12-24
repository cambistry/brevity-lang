---
created: 2026-12-24
---
# A destructure of an `if` of calls of several values fails at run time

From `one-answer-to-what-a-call-replies`' review (2026-12-24); on `main` too.

```brevity
pair = () -> { return 1, 2 }
other = () -> { return 3, 4 }
@nested = (m Integer) -> {
  x, y = if (m == 0) pair() else other()
  return x + y
}
```

`{ nested: 1 }`: js `ex: "'_': the destructure got 2 values for 1"`, erlang `ex: error`, rust
`re: 7` (right). It compiles on every target.

That ticket made the typer the one answer to what a call replies, refused a bind of one value
to such an `if` (`v Integer = if (…) pair() else other()`), and lowered a returned one
(`lowerReturnedIfs`). A destructure of one, each branch replying the destructure's slots, is
neither: each branch's reply should be destructured as a call's is.

## Want

- `x, y = if (c) pair() else other()` replies `7` on every target; typed slots too.
- A branch replying another count than the destructure's slots is refused at compile, as a
  destructure of a call is.
- A `front` test of the lowered form; one runtime test per target.
