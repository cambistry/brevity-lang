# An app's scratch files — 2026-12-01

Decided in discussion (`what-an-app-s-scratch-dir-implies`). Builds on
`file-and-dir-are-host-services-2026-11-29.md`: the host names no special place for state, and an
app writes where it likes in its tree. The board's Editor writes a ticket's body to a scratch file
so `$EDITOR` has a path: `scratch = Dir("./.scratch/*")`, in the app's tree.

## The app's choice, not the host's

`.scratch/` is a path the board chooses, like any of its state. The repo that holds an app keeps
it out of version control (here, `.scratch/` in `.gitignore`); the host says nothing about it.

## One file per ticket

A scratch file is named by its ticket's slug. A clean edit removes it. A file left by a crash or a
killed editor is overwritten by the next edit of that ticket, so at most one stale file per ticket
remains. Nothing sweeps the folder.

## Two boards on one checkout

Two boards are two hosts, so a scratch path has a representative in each, and nothing serialises
writes between them. Two boards editing one ticket at once write the same scratch file, and one
reads the other's text. Accepted: the ticket's own write is versioned, so the second save fails
with `conflict` rather than losing an edit silently.

## No host temp service yet

A temp folder outside the app's tree is a path that needs a grant. Nothing needs one now; it is
taken up with `design-where-a-host-s-grants-come-from`.
