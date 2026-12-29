---
created: 2026-12-02
---
# Epic: an actor's call of its own function should be a direct call

Split from `known-object-shapes-compile-to-slots` (the user, 2026-12-02: "Direct call optimization
will be a separate epic").

Today: by its measurement, 60,000 local calls and 20,000 destructures take ~320 ms on js and ~360 ms
on rust, ~7 ms on erlang. On js, ~70% of it is the message machinery an own call goes through as a
message to self: `#selfSend`, `#dispatch`, `receive`, tag checks, `_bv_text_map`,
`_bv_unwire_reply`; containers are ~15%. Rust's own call is the same path: `self_send` →
`handle_op`, a match over every op, with JSON `Value` args, a `bv_as` per param and BigInt↔Value
conversions.

Expect: each function gets a direct entry (plain args in, plain values out) beside its dispatch
entry, which stays for the wire, inherited and outer calls. An own call, a lambda passed to a List
function, and a closure call use the direct entry.

Decide: what a direct call keeps of a message's semantics (the calling scope `(:from)`, an inherited
or overridden function, a fault's op and message), and the order of the targets.
