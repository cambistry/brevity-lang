---
created: 2026-12-24
---
# Fix: Erlang: a local lambda calling itself hangs

From `one-answer-to-what-a-call-replies`' review (2026-12-24); on `main` too.

Problem:

```brevity
pair = () -> { return 1, 2 }
@recur = (m Integer) -> {
  r = (c Integer) -> {
    if c == 0 { return pair() }
    return r(c - 1)
  }
  x, y = r(m)
  return x + y
}
```

`{ recur: 2 }`: js and rust `re: 3`; erlang never replies, and the actor answers nothing after.
A file-level function recursing the same way replies on erlang
(`__tests__/functions/forwarded_reply.test.js`).

Expect: erlang replies `3` too, and the actor goes on answering.

## Closed (2026-12-29)

Fixed on `main` (6e6837d42): `recur(2)` replies `3` on js, erlang and rust, and the actor goes on answering, by ae2b71d6e (what follows a
guard runs only past it). Not in the suite: its test is asked for in
`each-target-decides-where-a-body-ends`.
