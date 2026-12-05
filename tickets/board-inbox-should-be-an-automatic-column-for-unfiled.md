---
created: 2026-12-05
commit: https://github.com/cambistry/brevity-lang/commit/f58000fc548c0b4f95e256cdd7c2bd8bcbf3ee2d
---
# Board: Inbox should be an automatic column for unfiled tickets

The display title should still be configurable in the `columns` file.

This would replace the (unfiled) column behavior.

Tickets in Inbox (or whatever it is configured to be called) would be displayed with the most recent file dates at the top of the list.

## Done (2026-12-05)

- The status `inbox` is the automatic column, its name from `kanban/columns`. Unnamed there, it
  shows at the far right while it holds a card, as the `(unfiled)` column did, which is gone.
- It holds the tickets no other list holds, newest first by their `created` date (ties by slug,
  undated last), then any card `lists/inbox` names that has no ticket file.
- A card dropped or moved into Inbox leaves every list; its place there is its date's. A ticket
  listed in `lists/inbox` is in no other list, so it shows there already: nothing to migrate,
  and the file empties as its cards move.
- Filing a ticket in Inbox takes no list line.
