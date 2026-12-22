# A thin host for board.bv — 2026-11-27

Decision from discussion; not implemented. Answers the open question in the
`dogfood-the-kanban-board-in-brevity` ticket (is the Node host a target of its own, or a mode
of the JS one?): neither. It is a small runner script over the JS target. Builds on
`files-as-addressed-values-2026-11-25.md` and `file-views-and-codecs-2026-11-27.md` (hoisted
grants; `File` and `Dir` as host actors) and `stack-and-origin-2026-11-24.md` (a parent
translates addresses).

## What was considered
- **A language-agnostic `plover build` / `plover run` toolchain.** Dropped: Tensile (`tensile run`,
  a separate repo) already builds and hosts actor trees in any language. A second toolchain
  here would duplicate it.
- **Growing Tensile into the board's host.** Dropped for now: this repo shouldn't recreate or
  depend on Tensile. Its REPL also owns the terminal, which the board needs for itself.
- **A thin host in this repo.** Chosen. It gives the compiled program the capabilities it lacks
  and nothing more.

## The host
One Node script, `host/run.mjs` (location provisional), run as `node host/run.mjs kanban/board.bv`.
Shaped like Tensile's `js-host.mjs`.

1. **Compile in process.** `extract` and `compile` from `index.js`, target `js`. Import the
   output from a `data:` URL.
2. **Start the root.** `Actor.create(binding)`: the program sends through `binding.post(msg)` and
   receives through `actor.receive(msg)`. The JS target already exposes this interface.
3. **Route by address.** `post` sends `host/…` addresses to a handler table and returns the
   answer through `actor.receive`. Nothing else leaves the process. The terminal belongs to the
   program.
4. **Handlers are the capabilities.** One module per host actor, mapping operations to async
   functions and exporting the interface text that the compiler gets as `remotes`. Adding a
   capability means adding one module.
   - `terminal`: decoded keys, paint, size and resize, the alternate screen, and `hand!`
     (give the tty to a command, then take it back).
   - `process`: env, today, exit, signals.
   - `git`: commands run one at a time, with output and exit status.
   - `File`/`Dir`: bytes and Text only. Formats are the program's types, never the host's.
     Every path is checked against the grants before it is touched.
   - `clock`: `every`.
5. **Subscriptions.** `sub Terminal.key`, `sub Terminal.size` and `sub Clock.every` need
   handlers that keep replying in the protocol's subscription form. Take that form from an
   existing test of a subscription to a remote, not from a separate spec.

## Why it stays thin
- **The program sees only Plover messages,** never Node APIs. Tensile, a Rust host or a Bluster
  node can replace the script without changing the program.
- **Other targets:** the same handler table works behind a stdio pipe in place of
  `binding.post`. Add that only when a target needs it.
- **Out of scope:** no REPL, no introspection, no build cache, no packaging, no windows. Those
  are Tensile's.

## Open questions
- **Grants:** where the host reads them before the compiler emits a manifest. Interim option:
  the host's own list for the board.
- **Where `host/` lives:** at the repo root, or under `kanban/` while the board is its only
  user.
- **Who restores the terminal on a crash:** the host, always, whatever state the program is in.
