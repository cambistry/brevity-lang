---
created: 2026-12-04
commit: https://github.com/cambistry/brevity-lang/commit/48c9866a0a6d005abe2f30e1792dd509af8e46c6
---
# `$unsub` should end a subscription

First of the reactive-reads sequence (`notes/reactive-reads-2026-12-04.md`, "`$unsub`"). Nothing ends a subscription
today: no target, opre service or board service answers an unsubscribe.

```
{ op: "$unsub", to: <the $sub's to>, id: <the $sub's id> }
```

It carries the `id` and the whole `to` of the `$sub` it ends, and no args and no `ty`.
The subject sends nothing more under that id.

Want, on js, erlang and rust: a cell, a closure and a function drop the subscription a
`$unsub` names. In opre: File's `read`, Dir's entries and `names`. In the board's services
(`kanban/bv/system`): the terminal's `:key` and `:size`, the clock's `:every`.

## Decisions

- An `$unsub` that ends a subscription is answered with nothing.
- One that names no subscription (another id, `to` or sender, or carrying args or a `ty`) fails
  `ex: { $unsub: 'unhandled' }`, from the `to` it named: a sender that lost track hears so, and
  it is what any op nothing answers gets.
- An `$unsub` to a cell a block inherits ends the subscription the base holds for it.
- The board's services reply with no `from`, as their other replies do.

In `notes/reactive-reads-2026-12-04.md`, "`$unsub`".

Not here: a form by which a program ends its own `sub` (open in the note), and what a subject
lets go of when its last subscriber leaves
(`a-file-s-actor-should-be-released-when-nothing-watches-it`).
