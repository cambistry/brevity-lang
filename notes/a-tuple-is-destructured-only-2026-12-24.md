# A tuple is destructured only (2026-12-24)

The user, 2026-12-24, in review of `an-untyped-rest-param-is-refused`. Restates, and stands with,
`tuple-is-the-supertype-of-terms-2026-12-19.md`'s "A tuple has no accessors: neither `t.k` nor
`t[0]`" (that note's other lines are as `tuple-is-no-type-2026-12-23.md` leaves them). Supersedes, in
`tuple-is-no-type-2026-12-23.md`, the gloss "`f(t)` … is `f(t[0], k: t.k)`": the spread stands, the
reads it is written with don't. Settles item 1 of `reconsider-the-dot-accessor-into-tuples-and-terms`.

## Decision

- **A tuple has no accessors:** no `t.k`, no `t[0]`, no `t["k"]`. Its slots are taken by a
  destructure alone:

  ```brevity
  ...t = two()
  a, :k = t
  ```

- **Brackets included.** `[i]` is a type's or an actor's view (`bracket-access-2026-11-30.md`), and a
  tuple has none.
- **A tuple spreads into a call's args by standing there** (`tuple-is-no-type-2026-12-23.md`):
  `f(t)` passes `t`'s slots as `f`'s args, slot by slot, each typed as it is. No read is written.

## Follows

- An index read on a tuple is a compile error, as any read of a name that has no such view.
- It closes a hole: `x Text = t[0]`, `t` holding `(1, …)`, compiles today and replies
  `re: 1, ty: 'Text'` on js and erlang. A destructure's slot is typed, and its typed bind checked.

## Open

- A term's field, `p.x` (item 2 of the ticket), and a chain on a call's reply
  (`Git.run!(…).code`, item 4): not decided here.
