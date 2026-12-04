---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/f146391a724ca7f59c1f5d30b9f209a196795ff0
---
# opre runs a `.bv` actor a `.bv` uses

Blocks `board-bv-s-file-parts-should-use-file-and-dir-views`: the real board puts each
substantial class in a file of its own under `kanban/bv/`, reached with `use`, as its own actor
(the user, 2026-12-01). opre runs only a `.bv` root beside `.mjs` actors: a `use` of a `.bv`
fails, "opre runs a .bv root beside .mjs actors so far" (`opre/host.mjs`, `build`).

Want: a `use` path that names a `.bv` (`use Tickets = "./tickets"`) is built as the root is (to
`.opre-build/`, js), its interface given to the user as the dependency's document, and run as an
actor of the host beside the root, one per file however many use it, its own `use`s resolved from
where it is. Messages between them go through the host as between the root and an `.mjs` actor.
Tested in `__tests__/opre` with a fixture app of a root and a `.bv` actor it uses, which uses a
third.
