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
- `node oprehost/run.mjs <file.bv>` runs a small program that uses each host actor: it paints,
  reads keys, runs `git`, reads and writes a granted file, and ticks. Subscriptions to
  `Terminal.key`, `Terminal.size` and `Clock.every` keep replying.
- The terminal is restored on exit and on a crash, whatever state the program is in.
- Tests drive the host's routing with the existing helpers, matching exact replies.

Out of scope: running `board.bv` itself (`make-kanban-speculative-board-bv-compile-and-run`),
Rust and Erlang targets, REPL, introspection, build cache.

Decision (2026-11-28):
- The host lives in `oprehost/` at the repo root, a folder to workshop it in while the board is
  built on it. `node oprehost/run.mjs <file.bv>`; the note's `host/run.mjs` is
  that.
- No grants yet: there is no security concern while the host runs only our own programs. The
  host touches any path it's asked to. Grants are `design-where-a-host-s-grants-come-from`.
- Restoring the terminal on a crash is in scope.

Decisions (2026-11-29), superseding the layout above:
- **The host is `opre/opre.mjs`**, with npm aliases for `opre build <file.bv>` and
  `opre run <file.bv>`. A config file in `opre/` has it see the file system from the repo root.
- **Capabilities are not bundled with the host.** Each is its own Node module beside the
  program that uses it, and each is an opre actor: `kanban/bv/board.bv`, `kanban/bv/process.mjs`,
  and so on. A program names one by an extensionless relative path, `use Process = "./process"`
  (`a-use-path-names-an-actor-not-its-file`).
- **Start with one capability, `process.mjs`:** `env`, `today`, `exit`. The process actor
  handles signals itself (SIGTERM, SIGHUP: exit cleanly) and publishes none to the program.
  Terminal, git, file and clock come after the pattern holds.
- **Build output** goes to a hidden folder beside the root actor, one folder per source file:
  `kanban/bv/.opre-build/board.bv.build/build.mjs`; a dependency mirrors its path. `.opre-build/`
  is ignored at the repo level. `opre run` rebuilds each time.
- **Every target, per file.** A project config beside the root names each file's target, js by
  default; a non-js build runs as a child process over stdio, routed the same way. This pass
  builds js; each test or fixture names its target.
- **Tests:**
  - `__tests__/opre/<feature>/`: a test beside its `fixtures/` projects, exercising build, run
    and messaging abstractly (concurrent roots on one shared actor included). Its own jest
    project, excluded from `npm run test` and `test:browser`.
  - `kanban/bv/__tests__/`: a jest suite for the board's own actors, not part of the repo suite.
    Tests written in Brevity come later.
- Done when, for this pass: `opre run` runs a fixture that uses `process.mjs`, `opre build`
  writes the build folder, and both suites pass.
- **An app is a folder.** `opre build path/to/app` and `opre run path/to/app` name the folder's
  root actor, `main` (`a-use-path-names-an-actor-not-its-file`). The folder is the app's root:
  `/name` resolves from it, and it holds the app's opre config. `opre run path/to/app/main.bv`
  is an error that says to name the folder; so is `path/to/app/main`, a second spelling of the
  same actor. A file inside an app isn't run on its own. The board becomes `kanban/bv/main.bv`,
  run as `opre run kanban/bv`.

## Done (2026-11-29)

- `opre/opre.mjs`: `opre build <app>` and `opre run <app>` (`npm run opre -- …`, or bare after
  `npm link`: `bin` in `package.json`), apps read from the root `opre/opre.json` names.
- `opre/host.mjs`: an app is a folder with a `main.bv`; a `use` path resolves to the one actor
  it names (a file of that name, or a folder's `main`); the root builds to js in
  `<app>/.opre-build/main.bv.build/build.mjs`; messages route between the root and its actors
  as objects; apps in one host share an actor. `run` sends `start.` to a root that answers it.
- An actor beside an app is a module exporting `{ document, create(binding) }`: `document` is
  its service document, the dependency's type; `binding.process` is the process it runs in.
- `kanban/bv/process.mjs`: `env`, `today`, `exit.`; SIGTERM and SIGHUP exit 143 and 129.
- Tests: `npm run test:opre` (`__tests__/opre/`: build, the folder rule, resolution, messaging,
  a shared actor, the command) and `npm run test:board` (`kanban/bv/__tests__/`), their own jest
  projects, outside the targets'. `.opre-build/` is ignored by git and lint.
- Not yet: a `.bv` dependency of the root, targets other than js, the other capabilities.
