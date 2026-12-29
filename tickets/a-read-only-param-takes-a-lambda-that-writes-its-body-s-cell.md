---
created: 2026-12-21
---
# Fix: a read-only param takes a lambda that writes its body's cell

Follow-up of `a-body-s-cell-written-by-a-function-it-passes-fails-on-erlang-and-rust`.

Expect: a read-only `->` param refuses a lambda that writes its body's cell: a compile error, as
`look(&g!)` gets ("'look' takes a read-only function here, but … writes"), on every target, tested;
and the rule in a note.

Decided (2026-12-21, with the user): a function that writes a cell not its own writes, its
enclosing body's cell included: nothing in a function's type can say a write lands only in the
caller's cell. So a lambda writing its body's cell is a writing function (`writes: true`), and a
read-only `->` param refuses it, as it refuses `&g!` writing the same cell. A way to express such a
contained write may come later; there is none now, and a functional, immutable form is the better
answer.

The body's own write is unchanged: `m <- 1` on its own cell, directly or through a local `g!()`
it calls, doesn't make the body a writer. Only a call of a writer (`fire!(…)`) does.

Problem:

```brevity
look = (f () -> (Integer)) : Integer -> { return f() }

@w = {
  m *Integer = 0
  k = look(() -> {
    m <- 1
    return 1
  })
  return m + k
}
```

compiles on every target on that ticket's branch (js and erlang reply 2): `checkReadOnlySlots` in
src/effects.js catches only `scope.write`, and the new `writesCell` path passes it by.

## Closed (2026-12-29)

Merged into `a-write-through-a-lambda-or-a-class-body-isn-t-counted`.
