---
created: 2026-12-15
---
# board should take a file path and run multiple instances

opre run kanban/bv should take the path of the board's directory (.kanban).

Use the new System.args feature to obtain.

Want: Run multiple boards from the same application source.

This will require a github config file at the least.

## Decisions

- **The board's location is positional, and always given:** `opre run kanban/bv <board>
  [--print …|--watch …]`. No default. (2026-12-16)
- **A relative location is read from the folder `opre run` was run from:** `Command.cwd`, the
  board's folder `"#{Command.cwd}/#{board}"` (an absolute `board` as it is). Not `Application`:
  the folder is the invocation's. (2026-12-16)
- **Its sync settings are in `<board>/.config.yml`,** YAML: what it needs to pull from and push
  to the GitHub sync branch (the remote and the branch). (2026-12-16)
  - Read by hand in Brevity, no YAML parser ported (2026-12-16): a File codec in the board for
    the subset it needs, a flat mapping of `key: value` lines (comments and blank lines skipped,
    anything else an error naming the line).
- **One process per board:** each board's actors hold its state. (2026-12-16)
- The model actors' literal `../../../.kanban/…` paths become the board's folder, passed down to
  them.
- Out: the board's own files (`columns`, `lists/`) as YAML: `the-board-s-files-as-yaml` (Inbox).
- Built: the board's folder is `model/place.bv`, read by each model at file level. It holds
  nothing; its `folder` and `rest` read `Command` when asked. `.config.yml` keys are `remote`
  and `branch` (defaults `origin`, `kanban`). Any other key, or a line of any other shape, is a
  sync status naming the line, and nothing syncs until it's mended. The file is read before each
  sync or poll. (2026-12-16)

## Blocked

Waits on `erlang-and-rust-a-file-actor-s-init-read-of-another-of-its-app-s-actors-fails` (top of
Queued). The models' file-level `board Text = Place.folder` is that shape. On erlang,
`model/lists.bv` answers the board before its body has run, and the print hangs ("no actor
answers null"). On rust, the read gets nothing. On js it all works.

Done, on `t/board-should-take-a-file-path-and-run-multiple-instances` (WIP commits):
- `model/place.bv`. The literal `.kanban` paths in `__main__.bv`, `model/{lists,tickets,claims,sync}.bv`
  are the board's folder. Run with no board: usage, exit 2. No worktree: the setup naming the folder.
- `model/sync.bv`: `remote`/`branch` from `.config.yml`, read by hand (`configure!`). It makes
  its File inside `configure!`, which works around
  `js-a-child-actor-s-file-level-service-made-and-read-only-in-a-function-hangs` (Exterminate).
- `npm run board` passes `.kanban`, `profile-bv.mjs` passes its copy, and the README documents
  `<board>` and `.config.yml`.
- Every bv test passes its board folder. `start.test` adds usage, a relative board read from
  `cwd`, and the no-worktree message. `sync.test` adds the `.config.yml` case: remote `hub`,
  quoted branch, comments, a bad line, an unknown key.
- Green on js: `npm run test:board` passed every file but `print.test`, which fails on erlang
  (above) and didn't reach rust.

Next, once the blocker lands: rebase, run `print.test` on all three targets, do the review probe
(the `### Probed` table: print/watch/start with an absolute and a relative board, and
`.config.yml` forms, on js/erlang/rust, against `main`), and ready with `npm run test:board`.
