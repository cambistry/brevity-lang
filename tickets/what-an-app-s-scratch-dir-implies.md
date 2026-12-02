---
created: 2026-11-29
---
# Work out what an app's scratch dir implies

From planning the queue (2026-11-29). `board.bv`'s Editor writes a ticket's body to a scratch
file so `$EDITOR` has a path; the decision is an app-relative `Dir("./.scratch/*")`.

To work out:
- whether `.scratch/` is gitignored, by whom, and whether the host names it at all (the
  host-services note says the host names no special place for state);
- cleanup: a scratch file left behind by a crash or a killed editor;
- two instances of one app (two boards on one checkout) sharing it;
- whether a host temp service, outside the app's tree, is wanted later, and the grant it needs
  (`design-where-a-host-s-grants-come-from`).

## Blocked (2026-12-01): proposals for the user to decide

Frame (`notes/file-and-dir-are-host-services-2026-11-29.md`): the host names no special place for
state, and an app writes where it likes in its tree. So `.scratch/` is the board's choice of
path, and each question below is the app's to answer, not the host's.

1. **Gitignored, by whom.** The repo that holds the app ignores it (`kanban/.scratch/` in this
   repo's `.gitignore`), as for any app state; the host says nothing. *Leaning: this.*
2. **Cleanup after a crash or a killed editor.** Options: (a) one scratch file per ticket, named
   by its slug: a leftover is overwritten by the next edit of that ticket, and removed after a
   clean one; no sweeper. (b) the Editor clears `.scratch/` when the board starts. *Leaning: (a);
   at most one stale file per ticket, harmless.*
3. **Two boards on one checkout.** Two hosts, so two representatives of a scratch path, and no
   serialising between them. Editing one ticket in both at once overwrites one scratch file with
   the other's. Options: (a) accept it: name by slug; the ticket's own write is versioned, so the
   second save to the ticket fails with `conflict` rather than losing an edit silently. (b) name
   by slug and a per-run token, at the cost of leftovers that (2a) no longer overwrites.
   *Leaning: (a).*
4. **A host temp service outside the app's tree.** Not now: nothing needs it, and a path outside
   the tree needs a grant (`design-where-a-host-s-grants-come-from`). Revisit with that ticket.
   *Leaning: defer.*

On acceptance: write the decisions to a note (`notes/app-scratch-files-2026-12-01.md`) and add
the ignore line; the board's use of it lands with `board-bv-s-file-parts-should-use-file-and-dir-views`.
