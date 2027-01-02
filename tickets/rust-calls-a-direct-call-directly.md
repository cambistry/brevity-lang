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

## Done (2027-01-02)

ce81842b3 on `t/optimize-and-or-inline-local-self-call-messages`.

- A marked call runs its op's arm with no message (`bv_direct__<op>`, handlers.js `directMethods`): the arm's guard, its args' checks, the calling scope (`bv_direct_at`), the function's own cells and the reply's reading kept.
- The user's lean rule (note, "Decision 3 on rust"): a direct call to a private function that never waits, its params scalar and positional with no default, given args of those types, its value a `Reply`, runs `<name>_lean`: the body, the args as they're held, no Values between. Which functions go lean is rust's own choice of holding, made in program.js from the tree's `mayWait` and `direct`: no shared rule is decided here.
- Decision 3's fault half: a launched self-call's fault ends it and the caller goes on, on rust (`bv_launch`, and `bv_silent_call` for a silent direct call) and on erlang (`try … catch` at its two `LaunchStatement` sites), the switch on and off. The wait half is `rust-runs-a-silent-self-call-up-to-its-first-wait`.
- Left as messages on rust in this step: a class's functions, a call scoped to its caller's (`direct.scope`) going lean, a lambda's call.

### Probed

| What | Switch off | Switch on |
|---|---|---|
| `silent_self_call.test.js`, js/erlang/rust/browser | 8/8 | 8/8 |
| rust project, full (less `infra/fresh_workspace`), shuffled | 5137/5137 | 5137/5137 |
| `infra/fresh_workspace.test.js` alone | not probed | 1/1 |
| board project | not probed | 375/375 |
| erlang project, full, shuffled | 5138/5138 | not probed |
| js, browser, dom, wire, front | not probed (readying runs the suite) | not probed |
| 100k calls of `sq(i)` in a loop, rust (loop alone 173 ms) | 617 ms, 4.4 µs a call | 202 ms, 0.29 µs a call |
| 100k calls of `loose(i)` (an Anything param: its arm), rust | 640 ms, 4.7 µs a call | 621 ms, 4.5 µs a call |
| the bv board's profile | not probed: waits on `fix-the-rust-board-faults-as-list-ticket-on-the-live-board` | not probed |

`infra/fresh_workspace.test.js` hung twice inside a full rust run with the switch on (both workers idle, no child process), and passed alone; its ticket is `a-cloned-rust-workspace-caches-the-clone-s-old-binary-as-new-code-s`.

A direct call to an arm saves little (4%): a call's cost is its arm's Value args and checks, not the message's routing. The gain is the lean path's.
