---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/bfdf94642536463771c107356e3c815fdb5f1864
---
# A folder's actor should be its `__main__`, and `opre run` should run any actor

## Decision (the user, 2026-12-02)

- A folder's own actor is its `__main__` file (`__main__.bv`, `__main__.mjs`), not `main`.
- `opre run` runs any actor by its path, as well as a folder.

Why `__main__`: it claims only what is true, the entry when the folder is run or used. Python's
`python -m pkg` runs `pkg/__main__.py`, the same thing. Brevity already writes system names in
dunder style (`HTML:div:123:__creator__`). Rejected: `&` (a shell operator: every command naming
the file needs quoting), `__` (reads as a placeholder; unsearchable), `__index__` (a web metaphor),
`__root__` and `__top__` (the folder's actor is no parent of the files beside it: the actor tree
is the `:` tree, folders are the `/` tree; and "root" already means the repo root in
`opre/opre.json`, an app's first actor in `opre/host.mjs`, and the `/` address).

## Today

- `ROOT_NAME = 'main'` (`opre/host.mjs:24`). `resolveActor` (`:41`) takes a folder named in a
  `use` path to its `main`, and `appOf` (`:73`) takes `opre run <folder>` to its `main.bv`.
- `opre run` takes only a folder: `opre run kanban/bv/view` fails, "an app is a folder".
- 17 tracked `main.bv`/`main.mjs` files, most of them test fixtures under `__tests__/opre/` and
  `kanban/bv/__tests__/fixtures/`, and `kanban/bv/main.bv`.

## Want

- `ROOT_NAME` is `__main__`; every `main.bv` and `main.mjs` that stands for its folder is renamed.
  A file named `main` is an ordinary actor.
- `opre run <path>` runs the actor the path names, resolved as a `use` path is: a file, or a
  folder's `__main__`. `opre run kanban/bv/view` runs the view; `opre run kanban/bv` runs
  `kanban/bv/__main__.bv`.
- The address of a folder's actor is the folder's (`/kanban/bv`), never `…/__main__`. A `use`
  path naming `__main__` is an error: the folder is its name.
- Errors and comments in opre say `__main__`.

Decide: an app's folder (where `/` paths start, where `opre.json` and `.opre-build` live) when
`opre run` names a file. Default: the folder the file is in.

Coordinate with `an-app-s-root-should-run-as-an-actor`, which makes the board's view its root: the
view becomes `kanban/bv/__main__.bv`, or stays `view.bv` and is run by path, whichever lands second
settles it.

Done when: the renames are done, `opre run` takes a file or a folder, a test runs an actor by its
path and one runs a folder's `__main__`, the board runs with `node opre/opre.mjs run kanban/bv`,
and `npm run test:board` and the opre tests are green.

## Decision (default taken, 2026-12-02)

- When `opre run` names a file, the app's folder is the folder the file is in: its `/` paths
  start there, and its `opre.json` and `.opre-build` are there. A folder's app is the folder.
- `an-app-s-root-should-run-as-an-actor` landed first: the board's view is `kanban/bv/__main__.bv`.
