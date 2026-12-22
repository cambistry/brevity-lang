# plover builds an app for a target: js, erlang or rust (2026-12-10)

Adds to notes/board-host-2026-11-27.md (plover builds an app's files to js) and
notes/plover-reuses-builds-2026-12-03.md (a build reused while its inputs match). Replaces the
`targets` map an app's `plover.json` could hold, which plover never read past js.

## Decision

One target an app, named on the command line: `plover run --target erlang <app>`,
`plover build --target rust <app>`; js by default. Every `.bv` file of the app is built in it. A
file in one language beside files in another is out of scope.

Each target's build sits beside the others', in the source's `.build` folder: `build.mjs`,
`build.erl` with its `build.beam`, `build.rs` with its binary `build`. Each has its own record
(`build.mjs.json`, `build.erl.json`, `build.rs.json`), so switching target rebuilds nothing.

How each runs:
- **js:** the module, loaded into the host.
- **erlang:** one VM a host starts, at first need, running `brevity_router` over stdio. Each
  file's beam is loaded by the router (`load_beam`) and each actor spawned in it. The shared
  runtime (`brevity_rt`) and the router are compiled into `.plover-build/erlang`. A file's module
  is named for its address (`bv` and the address, each character outside `[A-Za-z0-9]` as `_`
  and its hex), so the beams of every file live in one VM without clashing.
- **rust:** cargo builds each file's program, optimised, in one workspace of the app's
  (`.plover-build/rust`), its dependencies built once there. Each actor is a process.

Every target's actor has the face a js build's has (`create(binding)`, `receive(msg)`), so the
host routes to it as to any other, and the `.mjs` actors beside the app run in the host on
every target. Messages cross into erlang and rust as JSON lines: an Integer as a bare number
both ways (a BigInt in the host), a List as an array (`src/codegen/wire_json.js`).

A fault in an erlang actor's op reaches the host as a `bv-fault` line on the VM's stderr; an
actor that exits is reported with its reason. Both go to the app's fault log, as a js fault
does.

### What a target's actor does while it waits

An actor waiting on a reply serves the ops that reach it meanwhile: js runs them concurrently,
erlang dispatches them inside the wait and, when one returns, looks in its queue for the reply
it waits on before reading another line. A reply that came while the actor was serving another
op is not lost. Rust's `await_response` dispatches what it reads inside the wait too, and
keeps a reply to a wait outside it for that wait (`bv_arrived`).

## Measured (2026-12-10)

The board (`kanban/bv`) over this checkout's `.kanban` (about 1000 tickets), `kanban/profile-bv.mjs`
on one machine, no load. The CPU and its profile on erlang are the host's only.

| | js | erlang |
|---|---|---|
| build, cold | 3.8 s | 26 s (erlc) |
| first paint | 1.0 s | 3.4 s |
| start, until quiet | 1.3 s, 755 messages | 5.9 s, 1354 messages |
| a cursor key, to paint (median) | 25 ms | 12 ms |
| a column key | 27 ms | 16 ms |
| a drop | 809 ms | 378 ms |
| `--print` (whole board) | 1.7 s | 4.6 s |

Erlang paints a key in half the time and a drop in under half. It starts slower: the VM's start
and the loading of the beams are in its first paint, and it sends nearly twice the messages
before it's quiet. A cursor key sends 8 messages on either target, a drop 220 to 260: how much
of a key's time is those messages between files, rather than the work in each, isn't measured
(profiling components apart was out of scope). The host's own CPU under erlang is mostly the JSON lines' parsing (`bigintJsonParse`) and
its garbage.

### With rust (2026-12-13)

The same, three days on (about 1050 tickets), each target measured the same day: this machine
was slower that day, so compare a row across, not with the table above.

| | js | erlang | rust |
|---|---|---|---|
| build, cold | 8 s | (see below) | 8.5 min (12 min CPU; cargo, one file after another) |
| first paint | 4.2 s | 5.2 s | 3.6 s |
| a cursor key, to paint (median) | 112 ms | 17 ms | 39 ms |
| a column key | 76 ms | 17 ms | 42 ms |
| a drop | 2289 ms | 534 ms | 1118 ms |
| `--print` (whole board) | 5.1 s | not measured | 4.9 s |

Rust paints a key in about a third of js's time and a drop in half, and erlang in half of
rust's again. A cargo build is the cost: each file is a release build, `__main__` the longest at
about 3 minutes. That day's erlang build read 31 minutes, against 26 s before, so the builds'
times that day stand only for rust's own. Its `--print` gives js's output line for line.

Rust alone, 2026-12-14, on `main`'s wire forms (an op's args bracketed, a reply collapsed): a
cold build of 5.8 min (9.8 min CPU), first paint 1.7 s, quiet after 4.2 s with every ticket file
read (487 messages, 1042 reads, as js and erlang read them), a cursor key 30 ms (median), a
column key 38 ms, a drop 823 ms. On 2026-12-13 its start went quiet for the profiler after 89
messages and 3 reads, and its first key took the rest of it, 1.5 s; on these forms it doesn't.

## Open

- Whether an erlang actor serving ops inside a wait gives the same orders of effects as js's
  concurrent runs, for an app whose result depends on that order. The board's doesn't.
- A target per file (mixing), and a target an app names for itself, if the command-line switch
  stops being enough.
