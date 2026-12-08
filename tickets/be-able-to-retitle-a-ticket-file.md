---
created: 2026-12-06
---
# Be able to retitle a ticket file

Might need a forwarding mechanism.

## Blocked

A design question before any code: what does retitling change, and what forwards?

A ticket's slug is its file name and is referenced by: its list line (`lists/<status>`), `blocked`,
`claims/<slug>`, other tickets' text, `kanban/landed` on `main`, its `t/<slug>` branch (here and on
origin) and `.worktrees/<slug>`, its `commit:` link (a compare URL naming the branch), and commit
messages and notes.

Options:
1. **Heading only.** Retitling edits the `# Title`; the slug never changes. No forwarding needed.
   Cheap, but the slug keeps saying the old thing (the filter matches title and slug both).
2. **Rename everywhere, no forwarding.** The board (and a `claim.mjs retitle <old> <new>`) renames
   the file and rewrites, in one `kanban` commit, its list line, `blocked`, its claim, and slug
   mentions in other tickets; renames `t/<old>` here and on origin, and the worktree. `landed`
   lines, commit messages and notes keep the old slug.
3. **Rename plus a forward stub.** As 2, and `tickets/<old>.md` stays as a stub (`forward: <new>`)
   that the board hides and the scripts follow (`claim.mjs`, `review.mjs`, `land.mjs` given the
   old slug act on the new), so what can't be rewritten (landed lines, notes, commit text,
   other stations' worktrees) still resolves.

Leaning: 3 for tickets with a branch, landed line or claim; a ticket in Inbox, Hopper or To Do
with no branch takes 2, no stub. Where should it be triggered: a board key (`t`?), the edit
form, `claim.mjs`, or all?

Nothing done yet; no worktree made.
