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

## Done

The cause: rust's bind of a call on an instance kept the reply whole, a tuple of one (`[v]`), wherever rust holds the bind's type as a `Value`. That covers a List, a Map, a term and `Anything`, not just a tuple. `as_check` lowers `r List[Ticket] = if (…) c.rows() else c.matching(ws)` to a bind in each branch, `asraw1_v List[Ticket] = c.rows()`, and then `asraw1_v as List[Ticket]`. So the `as` read `[[…]]`, a List whose one element is the List. It doesn't depend on the tickets: any `columns` file gives the board columns, so the loop at `model/tickets.bv:281` runs, and it panicked with no tickets at all. Without a `columns` file, the loop never ran.

The fix (`src/codegen/rust/expressions.js` `rustBindValue`): only a bind typed as a tuple keeps the reply whole. Every other bind takes its one value, as erlang's (`bv_object_one`) and js's do.

The test: `__tests__/classes/instance_replies.test.js`, an instance taken from a cell with `as`, its List reply bound through an `if` as `List[Entry]`, both a List of one and an empty one. It fails on rust without the fix, and passes on js, erlang, rust and browser.

### Probed

| Probe | Before | After |
|---|---|---|
| the board on rust, the live `.kanban` (`profile-bv.mjs --target rust --keys 40`) | panics `bv_as:as List[Ticket]: got List` (value `[[]]`), then `ex_response`; a key paints 1064 bytes | no panic; a cursor key paints 11012 bytes (js: 11048) |
| the board on rust, no tickets, a one-line `columns` file | panics | (the same path) |
| `rb/col.bv`: Columns in a cell, `r List[T] = if (…) c.rows() else c.matching(ws)` | rust: every read `error`; js and erlang `0`, `4`, `0` | rust `0`, `4`, `0` |

Seen, not this ticket's: rust's board starts in 19.8 s with 86235 messages, 41223 of them file replies, against js's 7.5 s and 33313. The parent's rust step profiles it.
