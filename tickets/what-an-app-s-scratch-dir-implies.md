---
created: 2026-11-29
commit: https://github.com/cambistry/brevity-lang/commit/00cf91b1ad74d75180cc591f420fa780e3d59c4c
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


## Decision (2026-12-01, the user)

1. The repo that holds the app ignores `.scratch/` (this repo's `.gitignore`); the host says nothing.
2. One scratch file per ticket, named by its slug: a leftover is overwritten by the next edit of
   that ticket and removed after a clean one. No sweeper.
3. Two boards on one checkout: accepted. The ticket's own write is versioned, so the second save
   fails with `conflict` rather than losing an edit silently.
4. A host temp service outside the app's tree: deferred to `design-where-a-host-s-grants-come-from`.

Then: the note (`notes/app-scratch-files-2026-12-01.md`) and the ignore line.
