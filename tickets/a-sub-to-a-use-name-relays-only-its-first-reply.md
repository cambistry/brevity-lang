---
created: 2026-12-19
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-sub-to-a-use-name-relays-only-its-first-reply
---
# A `$sub` to a `use` name relays only its first reply

Follow-up of `a-use-name-is-the-file-s-own-in-an-address`, which relays a request to the file by
a `use` name (`to: ":Svc"`) out under its source (`./svc`) and its reply back, `fr: ":Svc"`.

A subscription by one relays its first reply and drops the rest (js, erlang; rust not probed):

```
{ id: "a", op: "$sub", to: ":Svc:n", fr: "c" }   out as  { id: "1", op: "$sub", to: "./svc:n", fr: ":" }
{ id: "1", re: 4, … }                             back as { id: "a", re: 4, to: "c", fr: ":Svc:n" }
{ id: "1", re: 5, … }                             nothing
```

## Work

- Keep a relayed `$sub` (`$sub.`) open: each later reply under its id goes back under the
  caller's, until an `ex` ends it.
- A caller's `$unsub` of it (its subscription's id, `to: ":Svc:n"`) goes out as the relay's
  `$unsub`, and its answer back.
- Test on every target, beside `__tests__/cam/use_names.test.js`.

## Done

- A `$sub` or `$sub.` relayed by a `use` name stays open: each reply under the relay's id goes
  back under the caller's, its `fr` the `to` it named, until an `ex` ends it.
  - js: the forward stays when it says so (`#_testFwd`), and only a reply takes one.
  - erlang: `bv_use_sub_reply_`, from `read_loop`, where an unawaited reply lands.
  - rust: from `bv_receive`, in `bv_use_relay`.
- The caller's `$unsub` of it (its id, its `to`, its sender) goes out as the relay's
  `$unsub`, and nothing comes back; what the relay kept for it goes. Each target keeps its open
  relays by caller, id and `to`, so two callers can hold one id. A `$unsub` naming no open
  subscription goes out as any request does, and the source's answer comes back from where it
  named.
- Tests: three steps in `__tests__/cam/use_names.test.js` (each reply then `$unsub`; two callers
  under one id; an ex ends it, then a `$unsub` naming none), on every target. One through opre in
  `__tests__/opre/use_names/use_names.test.js`: a File's `read`, subscribed to by `:File:1:read`,
  hears a write and nothing after its `$unsub`, on js, erlang and rust.

### Probed

`main` is origin/main 165220cf9.

| shape | main js / erlang / rust | branch js / erlang / rust |
|---|---|---|
| `$sub` to `:Svc:n`: two replies, `$unsub`, a later reply, a request | fails | right |
| two callers, one id, one ends | fails | right |
| `$sub.`: an ex ends it, then a `$unsub` naming none | fails | right |
| `$sub.` to the bare name (`:Svc`), two replies | not run | right |
| opre: `$sub` to `:File:1:read`, a write, `$unsub`, a write | js fails; erlang and rust fail, but js's failed run left the fixture's file written, so their result isn't theirs | right |
| the parent's four cases (a request, args, an ex, the file's own call) | right | right |

Not probed: a relayed subscription whose caller goes away without a `$unsub` (it stays open, as
any subscription does).

## Sent back from review (2026-12-21)

Each reply relays on every target, but on erlang an update is lost when an `ex` follows it while
the file waits on another reply (a relayed request in flight, or a handler's own call):

```
> { id:'a', op:'$sub', to:':Svc:n', fr:'c' }   > { id:'1', re:4 }
> { id:'b', op:'n', to:':Svc', fr:'c' }         (out as id '2')
> { id:'1', re:5 }   > { id:'1', ex:{ $sub:'gone' } }   > { id:'2', re:7 }
js, rust: a re 5, a ex gone, b re 7        erlang: a ex gone, b re 7
```

The same with `@own = () : Integer -> Svc.n()` awaiting in place of `b`: erlang loses re 5. main
loses it too (and every later reply). The cause: `bv_await_line_loop_` queues a `re` not for its
wait for `read_loop`, but dispatches an `ex` at once; the `ex` reaches `bv_use_sub_reply_` first
and erases the relay, so the queued `re` finds none.

Also, every target: a second `$sub` with the same id, `to` and sender overwrites the first's key;
`$unsub` then ends only the second, and the first relays on forever, without `fr`
(`{id:'a', re:7, to:'c'}`).

1. erlang: a relayed subscription's replies in arrival order while the file waits (queue its
   `ex` behind the `re` before it, or route both through `bv_use_sub_reply_` as they come).
2. A cam step beside the three new ones, every target: a sub open, a relayed request in flight,
   then a sub update and an `ex` before the request's reply. Optionally the handler-wait variant.
3. A second `$sub` of the same id, `to` and sender closes the earlier relay (its `$unsub` sent, it
   forgotten); or file the question as a follow-up and name it here.

### Answered (2026-12-21)

1. **erlang: a relayed subscription's replies go back in arrival order while the file waits.**
   `bv_await_line_loop_` hands a reply under an open relay's id (`{bv_use_sub_, Id}`), `re` or
   `ex`, to `bv_use_sub_reply_` as it comes (exported to the runtime). Queuing the `ex` behind the
   `re` would have kept their order but sent both after the awaited reply, unlike js and rust.
2. **Tests,** `__tests__/cam/use_names.test.js`, every target: a sub open, then a handler's own
   call awaited (`own`), a sub update and an `ex`, then the call's reply; and the same with a
   relayed request in flight. Both fail on erlang without the fix.
3. **A second `$sub` of one id, `to` and sender** is the wire's question: filed
   `a-second-sub-of-one-id-to-and-sender-by-a-use-name-orphans-the-first` (To Do).

Rebased onto `main` (af01473c2), clean.

Filed: `a-relayed-request-s-reply-is-held-while-the-file-waits-on-its-own-call` (Exterminate).

### Probed (2026-12-21)

`main` af01473c2, the branch, js / erlang / rust.

| shape | main | branch |
|---|---|---|
| sub open, `own` awaited, update, `ex`, then `own`'s reply | js, rust right; erlang loses the update (review) | right, all |
| sub open, a relayed request in flight, update, `ex`, its reply | js, rust right; erlang loses the update (review) | right, all |
| `$sub.` to `:Svc`, `own` awaited, two updates, `own`'s `ex`, an update | not run | js right; erlang, rust hold the first: filed |
| a `$sub`'s first reply while `own` is awaited | js right; erlang, rust held | the same: filed |
| a plain relayed request's reply while `own` is awaited | js right; erlang, rust held | the same: filed |
| `cam/use_names.test.js`, every step | | pass, js / erlang / rust / browser |
