---
created: 2026-12-29
children: one-value-set-on-a-file-s-held-actor-breaks-it, a-write-to-a-cell-with-no-setter-is-dropped-silently, a-name-that-may-hold-an-actor-by-a-union-or-a-cell-is-asked, a-declared-type-over-an-if-or-an-instance-call-replying-an-actor-isn-t-asked, an-instance-made-in-a-class-s-handler-and-replied-out-answers-wrongly, an-anything-param-given-a-private-instance-is-asked-on-the-wire, erlang-a-call-on-an-instance-a-class-s-function-replies-errors, erlang-a-nested-class-s-instance-can-t-reach-its-enclosing-actors, fix-a-lambda-called-in-a-class-block-s-function-hangs-on-erlang, rust-a-set-of-several-values-on-a-file-s-held-actor-has-no-dispatch, rust-a-writer-forwarding-a-writer-s-self-errors, rust-a-call-in-a-lambda-on-an-actor-replied-through-anything-goes-out-on-the-wire
---
# A held actor should be reached wherever it is held

Today: a set, a call or an `as` on an actor held by a file, a class, a union, an `Anything` or a reply isn't sent to it, or never comes back.

Expect: which actor a set, a call or an `as` goes to is decided once, in the front end, and every target reaches it.

## Order

The front end and js first, then erlang and rust (the user, 2026-12-29). The children are to be
consolidated so: a front-end and js ticket, then one a target, about five bugs in each.

## Where each fails

`front` is the front end's to fix, for every target. From probes on `main` (65bd5e8d3) and the
tickets' own tables; `?` is not checked.

| Bug | Where |
|---|---|
| `one-value-set-on-a-file-s-held-actor-breaks-it` | js, erlang, rust |
| `a-write-to-a-cell-with-no-setter-is-dropped-silently` | front, js, erlang, rust? |
| `a-name-that-may-hold-an-actor-by-a-union-or-a-cell-is-asked` | js, erlang, rust |
| `a-declared-type-over-an-if-or-an-instance-call-replying-an-actor-isn-t-asked` | js, erlang, rust |
| `an-instance-made-in-a-class-s-handler-and-replied-out-answers-wrongly` | js, rust |
| `an-anything-param-given-a-private-instance-is-asked-on-the-wire` | erlang, rust? |
| `erlang-a-call-on-an-instance-a-class-s-function-replies-errors` | erlang |
| `erlang-a-nested-class-s-instance-can-t-reach-its-enclosing-actors` | erlang |
| `fix-a-lambda-called-in-a-class-block-s-function-hangs-on-erlang` | erlang |
| `rust-a-set-of-several-values-on-a-file-s-held-actor-has-no-dispatch` | rust |
| `rust-a-writer-forwarding-a-writer-s-self-errors` | rust |
| `rust-a-call-in-a-lambda-on-an-actor-replied-through-anything-goes-out-on-the-wire` | rust |
