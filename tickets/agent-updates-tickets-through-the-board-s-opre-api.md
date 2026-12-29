---
created: 2026-11-26
---
# The agent should update tickets through the board's Opre API

Today: the agent edits `kanban/tickets/*.md` and `.kanban/lists/` by hand (`memory/workflow.md`, "Tickets and pasteables").

Expect: once the board runs in Brevity (`make-kanban-speculative-board-bv-compile-and-run`), its file actor opens an Opre API, and the agent creates tickets, edits their text, changes status and moves cards through it instead of editing files.

Today: a ticket file in no list goes to the top of Inbox, which is right for a new one, but a `git mv` of a ticket (seen 2026-11-28, commit `cd8a912c` on `kanban`) drops the old path from its column and adds the new one to Inbox.

Expect: a rename belongs in the API too. Renamed through it, a ticket keeps its column and place.

The agent could already work through a script without the port; the point is to exercise the board as a Brevity actor. The actor surface in `kanban/speculative/board.bv` (`@find`, `@restatus.`, `@create!`, `@place!`) sketches what such an API would expose.

Open: which operations the API exposes, how the agent reaches it (a CLI client, a running board, or both), and how moves sync between workstations.

Today: sync is git: each drop commits `lists/` on the `kanban` branch and pushes, and an open board fetches and rebases every 15 s (`kanban/README.md`).

Expect (possibly): workstations' boards are actors that reach each other over Bluster, the authenticated wire (`notes/stack-and-origin-2026-11-24.md`), so a move made through the API reaches other boards as a message rather than a git round trip.

Today: Binder, the sync application on Bluster, could almost carry ticket sync between workstations already.

Expect: Binder rewritten in Brevity, and ticket sync built on that version. That makes this ticket depend on two ports: the board's and Binder's.
