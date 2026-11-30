---
created: 2026-11-27
---
# Fix: a full test run times out tests under load

Problem: `npm run test` runs js, erlang, rust and dom together; on an 8-core machine the load
average reaches 21–23, and one or two tests time out per run, a different one each time (erlang
"router timeout waiting for event", 15 s; rust "binary timed out waiting to read input"; whole
files near 300 s). On 2026-11-27 five full runs failed this way. Each failing file passed alone,
and each project passed run alone.

Expected: a full run is green when every project is green on its own. Find what saturates: the
worker count per project (four projects' workers at once), the rust builds, the erlang VMs, and
size timeouts or workers so a failure means a real fault.

## Erlang half done (2026-11-29)

`erlang-tests-time-out-under-a-slow-full-run`: the router waits up to 60 s per event and an
erlang test up to 120 s, and a router timeout names its event. What's left: rust's "binary
timed out waiting to read input" and files near 300 s, and whether the four projects' workers
at once are what saturates the machine.

## Done (2026-11-29)

- Rust: a live actor waits up to 60 s per message (was 10 s), as erlang's router does per
  event, and a one-shot binary up to 60 s (`__tests__/helpers.js`, was 30 s). A real hang still
  fails at the test's 120 s timeout. `BREVITY_SPAWN_TIMEOUT_MS` still sets both.
- A cargo build takes a quarter of the cores (`--jobs`, `__tests__/rust-cache.js`;
  `BREVITY_CARGO_JOBS` overrides).
- Measured on a full run: load average peaks 27, mean 22, about as before, so the cargo cap isn't
  what loads the machine. The run is green (743/743 files, ~11 min); with the longer waits the
  load is tolerated, and what saturates is left unexamined.
