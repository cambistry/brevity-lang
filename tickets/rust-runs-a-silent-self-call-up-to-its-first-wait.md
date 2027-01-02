---
created: 2027-01-02
---
# Rust should run a silent self-call up to its first wait, then its caller goes on

Follow-up of `rust-calls-a-direct-call-directly` (decision 3 of notes/local-calls-go-direct-2026-12-31.md; the user chose A, 2027-01-02).

Today: rust runs a silent self-call (`f(x)...`, or one to a function that replies nothing) to its end, through its waits, before the caller goes on. A wait on another actor is a blocking loop (`await_response_in` reads the next line until its reply comes), so a callee can't stop at its wait while its caller goes on. The note's probe: a callee that appends `a`, waits on another actor, then appends `b`, with the caller appending `c` after the call, gives `abc` on rust and `ac`, then `b` on js. Its fault is isolated already (`rust-calls-a-direct-call-directly`): the caller goes on.

Expect:
- A silent self-call to a function the tree marks may-wait (src/direct_calls.js `mayWait`) runs up to its first wait, and the caller goes on. The rest of the callee runs once the wait's reply comes, as js runs it: the generated code is resumable there (async code, or a state machine per function that waits).
- **Sync code stays lean** (the user, 2027-01-02): a function marked never-waits, calling only others that never wait, stays a plain synchronous direct call, with none of the resumable machinery. Only what may wait pays for it.
- The note's second row gives `ac`, then `b`, on rust, with the switch on and off; a runtime test on every target. Erlang's step (`erlang-calls-a-direct-call-directly`) brings erlang to the same order.
