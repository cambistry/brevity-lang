---
created: 2026-12-29
children: a-set-on-a-held-actor-or-an-outer-cell-is-lost, a-held-actor-isn-t-asked-for-the-type-wanted, erlang-a-call-on-or-in-an-instance-fails-in-three-places, rust-a-call-on-a-replied-actor-or-a-writer-s-self-fails, an-instance-made-in-a-class-s-handler-and-replied-out-answers-wrongly, fix-an-actor-built-through-a-coerced-class-or-a-singleton-held-as-anything-is-sent-wrong, fix-a-bind-narrowing-an-actor-to-its-class-errors-at-run-time, fix-a-self-slot-in-a-reply-is-typed-actor-not-its-class, a-chained-call-on-an-actor-s-reply-at-file-level-fails-at-load-in-the-browser, rust-an-inlined-body-s-actor-set-reads-an-undefined-sctx
---
# A held actor should be reached wherever it is held

Today: a set, a call or an `as` on an actor held by a file, a class, a union, an `Anything` or a reply isn't sent to it, or never comes back.

Expect: which actor a set, a call or an `as` goes to is decided once, in the front end, and every target reaches it.

## Order

Its 12 open bugs were merged into these 5 (2026-12-29): the front end and js first, then erlang and rust.

| Ticket | Bugs merged | Where |
|---|---|---|
| `a-set-on-a-held-actor-or-an-outer-cell-is-lost` | 3 | front, js, erlang, rust |
| `a-held-actor-isn-t-asked-for-the-type-wanted` | 3 | front, js, erlang, rust |
| `erlang-a-call-on-or-in-an-instance-fails-in-three-places` | 3 | erlang |
| `rust-a-call-on-a-replied-actor-or-a-writer-s-self-fails` | 2 | rust |
| `an-instance-made-in-a-class-s-handler-and-replied-out-answers-wrongly` | kept as it is | js, rust |
| `fix-an-actor-built-through-a-coerced-class-or-a-singleton-held-as-anything-is-sent-wrong` | added 2026-12-29 | front, erlang, rust |
| `fix-a-bind-narrowing-an-actor-to-its-class-errors-at-run-time` | added 2026-12-29 | front, js, erlang, rust |
| `fix-a-self-slot-in-a-reply-is-typed-actor-not-its-class` | added 2026-12-29 | front |
| `a-chained-call-on-an-actor-s-reply-at-file-level-fails-at-load-in-the-browser` | added 2026-12-29 | front, js |
| `rust-an-inlined-body-s-actor-set-reads-an-undefined-sctx` | added 2026-12-29 | rust |
