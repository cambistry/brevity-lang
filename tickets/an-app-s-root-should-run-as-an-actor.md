---
created: 2026-12-02
---
# An app's root should run as an actor, with no `start.` message

Today: once every actor is up, `opre run` sends the root `start.` if its interface has one
(`opre/host.mjs:157`, `:262`). `kanban/bv/main.bv` does its work there:

    @start. = {
      Tickets.watch()...
      …
      View.start()...
    }

`start.` is a host convention, not a language form. It was introduced with opre
(`ee3eee51`) without a decision behind it.

Probed 2026-12-02 (js): an actor's top-level statements already run when it is created, sends
included. A root of

    use Ender = "./ender"
    @x = 1
    Ender.stop(code: 7)...

exits with 7 under `start`/`run`. Without `@x` it fails to compile: "This actor has nothing anyone
can reach: give it a public or protected name" (`src/validate.js:1745`).

Want:
- The host creates the root as it creates any actor, and its body runs then. No `start.`
  message, and nothing in opre names one.
- `main.bv`'s `@start.` body becomes its top-level statements.
- A root needs no public or protected name. Default, unless the user decides otherwise: opre
  tells `compile` the file is an app's root, and the reachability rule exempts it; any other file
  keeps the rule.

Keep: `View.start()` and `view.bv`'s `@start.` are an ordinary message between two actors,
not the host's convention. Whether the view should also begin in its own body is a separate
question, not this ticket's.

Find: every root that uses `@start.` (`__tests__/opre/files/fixtures/app/main.bv`,
`__tests__/opre/run/fixtures/app/main.bv`, `kanban/bv/__tests__/fixtures/terminal/main.bv`,
`kanban/bv/__tests__/fixtures/clock/main.bv`, `kanban/speculative/board.bv`), and whether
creation order matters: a root's body that sends to an actor not yet created.

Done when: no root and no host code uses `start.`, the board runs with
`node opre/opre.mjs run kanban/bv`, and the opre and board tests are green.
