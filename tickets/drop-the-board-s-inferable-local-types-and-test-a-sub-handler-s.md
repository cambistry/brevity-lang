---
created: 2026-12-05
---
# Drop the board's inferable local types, and test a sub handler's inferred local

Follow-up to `fix-an-untyped-local-loses-its-inferred-type` (`855c51be`), from review.
Rule: `notes/untyped-binds-take-their-value-s-type-2026-12-02.md`.

1. **The board's declarations.**

   Today: that ticket's bisection found about 50 sites in `kanban/bv` where
   a local's type had to be written for the board to work, kept "until this lands; drop them
   then". It landed; they weren't dropped (e.g. `slug Text = c.slug`, `kanban/bv/model/board.bv`).

   Expect: drop each type inference now gives, keeping only real conversions (`t Text = ls`, `ls` a
   `Lines`) and types inference can't know. Includes `today Text = Process.today` in
   `kanban/bv/__main__.bv` (`rejectKey!`), the workaround for
   `fix-a-remote-reply-bound-in-a-nested-block-sends-ty-null` (`99cde400`). A removal that breaks a board test is a bug in the
   rule's implementation: file it, keep that declaration.
2. **A `sub` handler's body.**

   Today: case 3 of the parent (`ns = tickets.names` inside
   `sub tickets, (…) -> { … }`) has no test: `__tests__/values/inferred_locals.test.js` has no
   `sub`.

   Expect: a test there: an untyped local bound from a call in a `sub` handler, sent on or
   replied, on js, erlang and rust.

Done when the board's tests are green with the declarations dropped, the `sub` case is tested,
and the full suite is green.
