---
created: 2026-12-19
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
