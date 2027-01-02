---
created: 2026-12-31
---
# rust should call a marked call directly

A step of `optimize-and-or-inline-local-self-call-messages`.

Today: an own call on rust is `self_send` to `handle_op`, a match over every op, with JSON `Value` args, a `bv_as` per param and BigInt↔Value conversions; the bv board's local calls take ~360 ms (`own-function-calls-are-direct`).

Expect: each own function, lambda and closure the tree marks direct has a direct entry on rust, typed args in and values out, beside its `handle_op` arm, and a marked call uses it, keeping what `a-direct-call-keeps-what-a-message-means` (notes/local-calls-go-direct-2026-12-31.md) decides. The suite passes with the switch on and off; measured both ways.

A silent self-call keeps decision 3 on rust too, direct or a message: today it runs to its end through its waits before the caller goes on, and its fault fails the caller (the note's "Silent calls today, by target"). Its step tests both: the caller goes on at the callee's first wait, and a fault in the callee leaves the caller's reply as it was.

## Claimed (2027-01-02)

Its waits are dropped at claim. `the-lowered-tree-marks-each-direct-call` is a sibling in Review on the epic's one branch. `fix-the-rust-board-faults-as-list-ticket-on-the-live-board` (Accepted, not landed) holds only the rust board's profile: the board faults there without it, so the on/off row on the board is taken once it lands. The suite runs both ways meanwhile.

## Decision 3 on rust (the user, 2027-01-02)

A silent self-call's fault is isolated in this step: the callee ends, the caller goes on, with the switch on and off. Running a silent self-call only up to its first wait, then letting the caller go on, is option A: rust's code that may wait is made resumable, in `rust-runs-a-silent-self-call-up-to-its-first-wait` (To Do), after the epic. A function that never waits stays a plain synchronous direct call. This step tests the fault half.
