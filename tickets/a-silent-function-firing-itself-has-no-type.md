---
created: 2026-12-27
---
# Fix: a silent function firing itself has no type

Found building `the-brevity-board-polls-the-branch-and-keeps-a-local-copy` (2026-12-27); `main`
alike.

Problem: a silent function that fires itself on the rest of a list fails to compile, on js and
erlang alike: `No type for this Identifier`, at the recursive fire's line.

```brevity
n *Integer = 0
note. = (k Integer) -> { n <- n + k }
each. = (at Integer, ks List[Integer]) -> {
  if (not List.empty?(ks)) {
    note((List.first(ks) as Integer) + at)...
    each(at, List.slice(ks, 1))...        \ No type for this Identifier
  }
}
```

Not narrowed: which Identifier (`each` itself, as its own type isn't settled while it's typed, is
the likeliest).

Expect: a silent function may fire itself, with a runtime test.

## Closed (2026-12-29)

Merged into `a-call-s-reply-doesn-t-give-its-type-everywhere-it-s-read`.
