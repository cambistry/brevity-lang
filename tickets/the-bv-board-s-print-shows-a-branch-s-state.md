---
created: 2026-12-31
---
# The bv board's `--print` shows a branch's state

Follow-up of `merge-trouble-isn-t-blocked`.

Today: a card on the bv board ends in `⎇`, then its branch's state, computed from git: `↑` when the branch
here has commits origin's hasn't (or origin has none), a red `✗` when a trial merge with origin's `main`
conflicts (`@conflicts!`, kanban/bv/model/sync.bv). `npm run board -- --print` shows the `⎇` and the
handle, not the state, so a session reading the board by `--print` can't see a conflict or an unpushed
branch.

Expect: `--print` gives each card's branch state as the board does, `↑` and `✗` after its `⎇`, the
`✗` unmarked by colour in a plain print; a trial merge that fails is said, as the status line says it,
never printed as clean. Tested in kanban/bv's print tests with a branch that conflicts and one not pushed.
