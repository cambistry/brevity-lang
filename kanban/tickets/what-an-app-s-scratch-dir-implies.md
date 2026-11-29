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
