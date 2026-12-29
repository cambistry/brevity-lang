---
created: 2026-12-27
---
# Fix: JS: a fire inside a lambda never runs

Found building `the-brevity-board-polls-the-branch-and-keeps-a-local-copy` (2026-12-27); `main`
alike.

Problem: on js (and in the page), a fire in a lambda's braced body is dropped: the lambda's
generated body is empty. Erlang runs it.

```brevity
n *Integer = 0
note. = (k Integer) -> { n <- n + k }
@over! = {
  over([1, 2]) (k Integer) -> { note(k + 100)... }
  return 0
}
@read = { return n }   \ after `over!`: js 0, erlang 203; expect 203
```

The lambda's body parses as `ImplicitReturn` of a call of `note.` (`elidedDot: true`), not a
launch; src/codegen/javascript/classes.js then writes a body with nothing in it. With or without
a capture alike. A fire at a function's top level runs.

Expect: a fire in a lambda runs on every target, with a runtime test (one actor across steps: the
fire's effect read back), and `site/board/board.bv`'s readers may then be
`over(todo) (l Text) -> { fetchFile(l)... }` again if that's wanted.

## Closed (2026-12-29)

A duplicate, folded into `js-a-lambda-s-launch-of-an-own-silent-function-never-runs`, its details with it.
