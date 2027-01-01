---
created: 2027-01-01
branch: t/fix-the-rust-board-faults-as-list-ticket-on-the-live-board
---
# Fix: the rust board faults `as List[Ticket]` on the live board

Problem: `BREVITY_DIRECT=off node kanban/profile-bv.mjs --target rust --keys 40 .kanban` (on `t/optimize-and-or-inline-local-self-call-messages`, whose generated code with the switch off is `main`'s) panics as the board starts:

```
thread 'main' panicked at src/main.rs:697:17:
bv_as:as List[Ticket]: got List
```

then `ex_response` over and over, at `main.rs:732`, `:5203` and `:665`. The board paints nothing more: under keys, each press costs 1 ms, 1064 bytes and 4 messages, where js's costs 37 ms and 11036 bytes. The board's tests pass on rust, so the live `.kanban` reaches a path they don't.

The bindings typed `List[Ticket]` are in `kanban/bv/model/tickets.bv` (162, 191, 199, 204, 281). Suspect line 281, `r List[Ticket] = if (List.size(ws) == 0) c.rows() else c.matching(ws)`: a Column's reply read as a bare `List`, with no element tag. It may be the same fault as `the-reader-takes-an-unreduced-inner-ty`'s board failures (a `List` reply's element tag).

Expect: the rust board runs on the live board as js does, with a test that reaches the path, and `profile-bv.mjs --target rust` profiles it. The rust step of `optimize-and-or-inline-local-self-call-messages` waits on this, for its A/B profile.
