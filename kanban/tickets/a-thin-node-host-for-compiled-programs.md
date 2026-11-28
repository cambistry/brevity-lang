---
created: 2026-11-27
---
# A thin Node host should give a compiled program terminal, process, file and clock actors

Today: a compiled JS program can run only under the test runner or Tensile. Nothing in this
repo gives it a terminal, processes, files or a clock. `kanban/speculative/board.bv` imagines
`host/terminal`, `host/process`, `host/git`, `host/clock`, `File` and `Dir`.

Want: the frame in `notes/board-host-2026-11-27.md`. It is one Node script that:
- compiles a `.bv` file to JS in process and starts its root with `Actor.create(binding)`;
- routes `host/…` messages to one handler module per host actor;
- answers through `actor.receive`.

Each handler module also exports the interface text the compiler takes as `remotes`
(precedent: `webview` in Tensile's `Runtime/js-host.mjs`). Lift the handlers' code from
`kanban/board.mjs`.

Done when:
- `node host/run.mjs <file.bv>` runs a small program that uses each host actor: it paints,
  reads keys, runs `git`, reads and writes a granted file, and ticks. Subscriptions to
  `Terminal.key`, `Terminal.size` and `Clock.every` keep replying.
- A path outside the grants is refused, and the terminal is restored on exit and on a crash.
- Tests drive the host's routing with the existing helpers, matching exact replies.

Out of scope: running `board.bv` itself (`make-kanban-speculative-board-bv-compile-and-run`),
Rust and Erlang targets, REPL, introspection, build cache.

Decide first (open in the note): where grants come from before the compiler emits a manifest,
and where `host/` lives.
