---
created: 2026-12-29
children: a-file-or-class-name-with-no-star-can-be-written, fix-a-file-binding-written-in-an-if-block-is-refused, an-event-handler-can-t-write-a-public-cell
commit: https://github.com/cambistry/brevity-lang/commit/1e9abbe1c74cb7ecb68727a968488a26a73dea38
---
# A write should be allowed or refused alike wherever it is

Today: a name with no `*` takes a write at file and class level, while a file binding written in an `if` block, an event handler writing a public cell, and a handler's own function writing a file cell passed to it are refused or fail.

Expect: one rule decides whether a write is allowed, in the front end, the same at file level, in a class, in a block, in a handler and in an event handler.

## Order

- `a-file-or-class-name-with-no-star-can-be-written`
- `fix-a-file-binding-written-in-an-if-block-is-refused`
- `an-event-handler-can-t-write-a-public-cell`

`a-handler-s-own-function-can-t-write-a-file-cell-passed-to-it` merged into `an-event-handler-can-t-write-a-public-cell` (2026-12-29).
