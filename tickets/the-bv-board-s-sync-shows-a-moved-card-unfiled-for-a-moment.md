---
created: 2026-12-05
commit: https://github.com/cambistry/brevity-lang/commit/89134065fd5a668271e79debc9780d0702790011
---
# Fix: the bv board's sync shows a moved card unfiled for a moment

When a sync must rebase with this board's moves not yet committed, `integrate!`
(kanban/bv/model/sync.bv) puts the lists back as committed (`git checkout -q -- lists`, then
`clean`), rebases, and makes the moves again (`Lists.replay!`). `checkout` writes the list files
one at a time, in its own order: when it writes the list the card moved into (taking the card
out) before the list it came from (putting it back), the card is in no list until the second is
written. The lists' own rule (kanban/bv/model/lists.bv, `put!`) is
the opposite: written so "a reader may see it twice for a moment, never nowhere".

Seen on `the-bv-board-s-move-after-a-first-push-sometimes-never-reaches-origin`, under load: the
board's watchers lag, and its screen showed the moment: no Inbox column, `alpha` alone in
"(unfiled)". A grab then (space) took `alpha` from "(unfiled)"; the next paint had Inbox back,
the carry's arrow was lost, and the drop put it where it was. Its test waits for the board to
come to its lists now; the board still shows the moment to a person.

Want: a sync's rebase never leaves a card in no list, on disk or on the screen. Ways: put the
lists back with each card's old list written before the list that took it loses it (as `put!`
writes), or don't touch the working lists at all (rebase the moves' commit, a temporary one, and
replay only on conflict), or hold the board's arranging while a sync rewrites the lists.

Related: `the-bv-board-s-cursor-leaves-its-ticket-when-a-change-lands-under-load` (Blocked).

Also seen while looking: `@sync.` and `@poll.` are sent without waiting (`Sync.sync...`,
`Sync.poll...`), and the Sync actor's handlers interleave at each git call, so a poll's fetch
and rebase can run beside a sync's commit and push in one repository. Not shown to fail.
