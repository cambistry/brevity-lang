---
created: 2026-12-22
assigned: Chriss-Mac-mini
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rename-opre-host-and-other-opre-references-and-files-to
---
# rename opre host and other opre references and files to plover throughout the repo

## Done

Per `notes/naming-opre-2026-12-16.md` (Plover decided; "the rename's reach" open). Defaults
taken, the reach being the title's "throughout the repo":

- Every `opre` / `Opre` / `OPRE` is `plover` / `Plover` / `PLOVER`, case-sensitively, in 141
  paths and 231 files: the host (`plover/`, `plover.mjs`, `plover.json`), its bin and scripts
  (`npm run plover`, `test:plover`, the jest project), its tests and fixtures
  (`__tests__/plover/`), the address helpers (`src/codegen/plover_tokens.js`, `_plover_quote`, …,
  erlang `bv_plover_split_`, …), `src/plover.js`, `src/plover_types.js`, the build dir
  (`.plover-build/`), the board's `npm run board`, `memory/` and the notes (21 renamed).
- The host's CLI is `plover` (the note's open "`plover run`, or a name of its own").
- Kept: `notes/naming-opre-2026-12-16.md`, whose subject is the old name. Words that only hold
  the letters (`dropRemoteParents`, `makeErlOpReturnThrow`, `TOpResp`) are mixed-case and
  untouched.
- No packet key is on the wire, so no message changes.
- Outside the repo, after landing: `~/code/kulakanban` (another workstation) reaches `opre/` by
  a relative path and needs `plover/`; a stale ignored `.opre-build/` may be left in a checkout.

### Probed

A rename, so the probe is that nothing is left and every project runs as before.

| Check | main | branch |
|---|---|---|
| `git grep -E 'opre\|Opre\|OPRE'` outside the naming note | 1,105 | 0 |
| js project | not run | 10004 pass |
| `test:plover` (was `test:opre`) | not run | 241 pass |
| `test:board` | not run | 322 pass |
| the board through the host (`plover run kanban/bv .kanban --print`) | runs (`opre`) | runs |
| lint (`src`, host, `kanban`) | 36 errors, `no-control-regex` in `kanban/` | the same 36 |

erlang, rust, dom and browser: in the readying run.
