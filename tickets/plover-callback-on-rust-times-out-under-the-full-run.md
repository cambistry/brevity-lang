---
created: 2026-12-22
---
# Fix: Plover's callback test on rust times out under the full run

Problem: `__tests__/plover/callback/callback.test.js`, "a function passed to another file actor, on
rust › is called back, from the body", exceeded jest's 5000 ms in `npm run test:plover` (the suite
took 322 s; other plover suites ran 190–370 s beside it). Run alone on the same tree it passes, its
first rust send taking 1102 ms and the next ones about 550 ms: the first send to a rust actor pays
its start, and under the full run's load that passes 5 s.

Seen on the combined tree of `a-bind-is-one-node-its-type-always-set` and
`codegen-decides-nothing-inventory-and-its-check` (generated code unchanged from `main`).

Expect: it passes in every run, the actor's start no part of the test's time.

## Work

- Find what the first rust send waits on (the binary's start, a build, the host's connection) and
  take it out of the test's time: started in `beforeAll`, or the host made ready before the first
  `send`. No longer timeout for the test.
- The same in the other plover suites that start a rust actor in their first `it`.

## Seen again (2026-12-22)

- On `main` (ae0039a88), `npm run test:plover` alone: `callback` (4) and `body` (1) on rust, the
  first `send` over 5000 ms; the suites took 365 s and 259 s.
- On a combined tree beside it: `callback`, `body` and `lambda_to_reading_param` on rust, in a
  plover-only run too; in the full run, 24 rust tests across four suites (`command` as well),
  most on the 300 000 ms `beforeAll` (the build). Each passes run alone (33 of 33).
- So it isn't the full run's load alone: plover's own suites, run side by side, start enough rust
  actors at once to push a first send past 5 s. Every plover suite with a rust actor is in scope.

## Folded in: `rust-opre-body-test-times-out-inside-the-suite` (2026-12-29)

`body` is one of the suites that ticket has in scope. Kept from it:

- `body.test.js` on rust, "is answered once the body has run" and "and so is one through the root",
  took 128 s and 241 s in two full runs (2026-12-18/19) against 18 s in a green one.
- Its three `n` messages reach `/model/m` while the body waits on `/model/p`'s `folder`. So check for
  a second cause than the actor's start: a race in rust's held messages (`bv_held`) that load
  exposes. Time the spawn and the first reply under load; a race is fixed in rust's wait.

## Done

- **What the first rust send waits on:** a binary new to the system is scanned as it first runs
  (macOS): ~120 ms idle, seconds under load. Each suite deletes its `.wire-build`, so every actor's
  binary was copied in anew from the rust cache, and the first send to each paid the scan. Measured
  on `callback`'s app: 200 ms a send that makes an actor; 3–5 ms with the binaries already run. A
  kept binary is put in place as a link to its kept entry (wire/kept_builds.mjs `place`), a copy
  only where it can't be: every root's binary is the one file, already run. A test of it:
  `__tests__/wire/build/build.test.js`, another root's kept binary the same file as the first's.
- **The race in rust's wait** (from `rust-opre-body-test-times-out-inside-the-suite`): a rust
  actor is ready to the host at its body's first wait, so requests reach it while its body runs.
  Its wait for an actor it makes (`await_new_response_in`, src/codegen/rust/program.js) took any
  message of the id it awaited, a request too: a request's id is its sender's. The board's
  `tickets.bv` sends `$new` to Dir with id 2, as `board.bv`'s `$sub` to its `changes` is; when the
  `$sub` came first, `tickets` was held as nothing, every call on it went to `""` (`:names`,
  `:[alpha.md]`), and the print never ended: the green board run of 2026-12-30 that hung for 9
  hours. It takes only a reply, as js's and erlang's waits do. A test of it on every target:
  `__tests__/classes/body_waits_on_new.test.js`.
- No test's timeout raised.

### Probed

| Check | Before | After |
|---|---|---|
| `callback` app on rust, `.wire-build` removed, `go`, `goArg`, `goHandler` | 393, 198, 196 ms | 5, 2, 2 ms (once each kept entry has run) |
| a binary's first run: clone / copy / link of a kept one | 116–161 / 117 / — ms | link 6 ms |
| board print, js, erlang and rust in turn, hosts kept open, 8 CPU-bound processes beside | hung within 2 tries of 36 (`tickets.bv` to `:names`) | 216 runs, none hung |
| `body_waits_on_new` on rust without the fix | — | fails: `$sub` to `:n` |

## Sent back from review (2026-12-30)

A regression: an erlang beam rebuilt in place writes through its link into the kept entry. `place`
(wire/kept_builds.mjs) links a kept binary into place, and says "Nothing writes into a binary in place: a
build renames a new one over it". Rust does (wire/rust.mjs: a partial, renamed). Erlang doesn't:
`compileBeams` (wire/erlang.mjs) writes each beam with `file:write_file(Beam, Bin)`, which truncates and
writes the file that is there, its inode kept.

```
$ printf old > kept_entry; ln kept_entry build.beam
$ erl -noshell -eval 'ok = file:write_file("build.beam", <<"new">>), halt().'
kept_entry: new        (one inode)
```

Through `build` (wire/host.mjs), three roots of `__tests__/wire/build/fixtures/reuse` on one kept dir: `a`
builds; `b` builds (the kept beams linked in); `b`'s `__main__.bv` gains `@extra = { return 1 }` and `b`
builds again; `c`, the original code, builds.

| After `c` builds | `main` (748ed2e87) | branch |
|---|---|---|
| the kept entry of the original `__main__.bv` | unchanged | `b`'s new code |
| `a`'s `build.beam`, never rebuilt | unchanged | `b`'s new code |
| `c`'s `build.beam`, fetched | the original code's | `b`'s new code |

An edit in one worktree changes the erlang build of every root holding the file's old code. The new test
checks only that two roots share an inode.

The race fix (`await_new_response_in` takes only a reply) is right: `body_waits_on_new.test.js` passes on js,
erlang and rust on the branch, and on `main` fails on rust (`$sub` `to: ':n'`). Keep it as is.

Before readying again (a fixup of this child's commit on `t/the-test-harness-ends-and-caches-truly`):
1. No binary is written into in place: `compileBeams` writes each beam to a partial and renames it over the
   beam, as rust's build does; or `place` copies where a later write may reuse the path.
2. A test in `__tests__/wire/build/build.test.js`: two roots linked to one kept entry, one's source changed
   and built again; the other's beam and the kept entry are still the original code's.
3. Ask the user whether to clear the kept erlang entries of the shared cache once fixed: one rebuilt in place
   by this branch's code, run anywhere, holds another code's beam under its key.
