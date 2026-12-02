---
created: 2026-12-02
---
# An app's actors should set themselves up when created, with no start messages

Today: once every actor is up, `opre run` sends the root `start.` if its interface has one
(`opre/host.mjs:157`, `:262`). `kanban/bv/main.bv` uses it to start each layer of the board in
turn, because no actor starts itself:

    @start. = {
      Tickets.watch()...   \ tickets.bv subscribes to its folder
      Lists.watch()...     \ lists.bv subscribes to its folder
      Board.watch()...     \ board.bv subscribes to Tickets.changes and Lists.changes
      Board.load!()        \ the first arrangement
      View.start()...      \ view.bv subscribes to Terminal and Board.changes, and paints
    }

`start.` is a host convention, not a language form. It came in with opre (`ee3eee51`) without
a decision behind it, and `@watch.`, `load!` and the view's `@start.` repeat it a layer down.

Probed 2026-12-02 (js):
- An actor's top-level statements run when it is created, sends included: a root whose body is
  `Ender.stop(code: 7)...` exits with 7.
- `sub` works there too: a root with `sub Clock.every(seconds: 60, immediate: true), (t Text) {
  now <- now + 1 }` at top level answers `now` with 1.
- The host already creates an app's actors before the ones that use them, the root last
  (`opre/host.mjs:243`–`254`; `build` orders `deps` that way).

Want:
- Each actor does its own setup in its body: `tickets.bv` and `lists.bv` subscribe to their
  folders, `board.bv` subscribes to them and arranges, `view.bv` subscribes and paints.
- `@watch.`, `load!`, the view's `@start.` and the root's `start.` are gone, and opre names no
  start message.
- The root uses only what tops the app's chain: `main.bv` is `use View = "./view"`. The host
  creates the rest because something uses it.
- A root needs no public or protected name. Default, unless the user decides otherwise: opre
  tells `compile` the file is an app's root, and the reachability rule exempts it
  (`src/validate.js:1745`); any other file keeps the rule.

Creation stays eager and in dependency order, as today. Lazy creation (an actor made when first
messaged) was raised and works too; eager is kept because it exists, gives a fixed start order,
and fails at launch rather than at first use.

Find: every `@start.` and `@watch.` (`__tests__/opre/files/fixtures/app/main.bv`,
`__tests__/opre/run/fixtures/app/main.bv`, `kanban/bv/__tests__/fixtures/terminal/main.bv`,
`kanban/bv/__tests__/fixtures/clock/main.bv`, `kanban/speculative/board.bv`, `kanban/bv/*.bv`),
and the board tests that send them.

Done when: no actor and no host code uses a start message, the board runs with
`node opre/opre.mjs run kanban/bv`, and the opre and board tests are green.
