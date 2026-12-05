---
created: 2026-12-05
commit: https://github.com/cambistry/brevity-lang/commit/cf9500b2d1ab99174a3ffc7541f128b2d405aaf1
---
# Fix: a `repeat while` body refuses a bare call by name

```brevity
settle! = {
  repeat while wanted {
    wanted <- false
    sync!
  }
  running <- false
}
```

"Unexpected token in while body: IDENT 'sync!'". The same `sync!` parses as a statement in a
function body and in an `if` branch; `sync!()` parses in the while body. The while body has a
statement parser of its own (src/parser.js, "Unexpected token in while body") with a short list
of forms: a set, a typed assign, a destructure, `name = …`, `$name = …`, and `name(…)`. A bare
name call isn't one of them, nor (likely) other statements a body takes.

Want: a while body takes what any body takes, by the same statement parser, not a list of its
own. Found on `the-bv-board-s-move-after-a-first-push-sometimes-never-reaches-origin`
(kanban/bv/model/sync.bv writes `sync!()` there).
