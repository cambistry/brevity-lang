---
created: 2026-12-06
---
# A function that reads nothing subscribable should refuse `$sub` and `$sub.`

From `once-reads-without-subscribing` (the user, 2026-12-06).

Today: a function whose body is `-> once { … }` refuses `$sub` and `$sub.` (`unhandled`); one not
marked `once` that reads nothing subscribable doesn't.

Expect: a function not marked `once` that reads nothing subscribable outside itself (no cell, no
call to a subscribable function, transitively) is refused the same way: subscribed to, it would
reply once and never again (`notes/subscribability-2026-11-23.md`, rule 1).

Waits on the mechanism that decides it: `investigate-subscribability-as-a-function-property` (Plan),
and for calls to other actors, subscribability published in the service doc beside `writes`
(`document-pure-functions-in-the-service-document`, Plan). Within an actor,
`src/codegen/ref_captures.js` `capturedRefs` already gathers a function's outside reads through the
functions it calls: an empty set is a function that reads nothing subscribable.

Expect: on js, erlang and rust,

- such a function answers `$sub` and `$sub.` with `unhandled`, as a `once` one does;
- `sub` or `sub...` to one the compiler can see (the actor's own, or a remote whose doc says so) is
  a compile error;
- a plain call to it is unchanged.
