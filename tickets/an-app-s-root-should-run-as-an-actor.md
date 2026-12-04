---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/2c441406838325d218195a72882b2c7a59458f21
---
# A file actor should exist from its first message, and an app need no start message

Design: `notes/a-file-actor-exists-from-its-first-message-2026-12-02.md`.

## Decision (the user, 2026-12-02)

- A file actor, `.bv` or `.mjs`, does not exist until a message is sent to it (`$extend`
  included). A `use` names it and does nothing.
- Loading the root is running the program. There is no start message.
- The board's view is its root.
- A file actor need not answer anything: its body may be all it is. The reachability rule
  (`src/validate.js:1745`, decided 2026-11-26 in `eliminate-need-for-the-noop-hack`) applied only
  to the file's actor, so it goes.

## Today

Once every actor is up, `opre run` sends the root `start.` if its interface has one
(`opre/host.mjs:157`, `:262`). The host creates every actor an app uses at launch, each before
the ones that use it, the root last (`:243`–`254`). `kanban/bv/main.bv` starts each layer of the
board in turn, because no actor starts itself:

    @start. = {
      Tickets.watch()...   \ tickets.bv subscribes to its folder
      Lists.watch()...     \ lists.bv subscribes to its folder
      Board.watch()...     \ board.bv subscribes to Tickets.changes and Lists.changes
      Board.load!()        \ the first arrangement
      View.start()...      \ view.bv subscribes to Terminal and Board.changes, and paints
    }

Probed 2026-12-02 (js): an actor's top-level statements run when it is created, sends and `sub`
included (a root with `sub Clock.every(seconds: 60, immediate: true), …` at top level counted 1).

## Want

- The host creates a file actor when the first message to it arrives: it runs the actor's body,
  then delivers the message. Messages that arrive while the body runs wait for it.
- The host loads the root at launch, and nothing else.
- Each actor sets itself up in its body: `tickets.bv` and `lists.bv` subscribe to their folders,
  `board.bv` subscribes to them and arranges, the view subscribes and paints.
- `view.bv` becomes `kanban/bv/main.bv`.
- `@watch.`, `load!`, the view's `@start.` and the root's `start.` are gone, and opre names no
  start message.
- The reachability rule is deleted. `__tests__/syntax/reachable.test.js`'s two error cases
  become cases that compile, and a file of only private names or only `use` lines builds and runs
  its body on js, erlang and rust. Both Rust (`src/codegen/rust/program.js:3515`) and Erlang
  (`src/codegen/erlang/program.js:2481`) decide whether to build an actor by the same check: an
  empty program there was the bug the rule came with.

Find: every `@start.` and `@watch.` (`__tests__/opre/files/fixtures/app/main.bv`,
`__tests__/opre/run/fixtures/app/main.bv`, `kanban/bv/__tests__/fixtures/terminal/main.bv`,
`kanban/bv/__tests__/fixtures/clock/main.bv`, `kanban/speculative/board.bv`, `kanban/bv/*.bv`),
and the board tests that send them or rely on every actor existing at launch.

Done when: an actor no message reaches is never created (a test), no actor and no host code uses
a start message, the board runs with `node opre/opre.mjs run kanban/bv`, and the opre and board
tests are green, and so is the full suite (`npm run test`), for the compiler change.
