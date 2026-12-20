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
