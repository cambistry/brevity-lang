---
created: 2026-12-04
commit: https://github.com/cambistry/brevity-lang/commit/66c26e743cce1d006b175e0dcfc88f545c7abb59
---
# A read made while answering a `$sub` should go out as a `$sub`

The core of the reactive-reads sequence (`notes/reactive-reads-2026-12-04.md`). After
`unsub-ends-a-subscription`.

A function's dependencies are the cells it captures. A read through an address made in its body
isn't one, so nothing tells the function when it changes:

```brevity
@rows = { map slugs, (slug) -> tickets["#{slug}.md"].title }
```

Want, on js, erlang and rust, as the note has it:

- While a body is evaluated to answer a `$sub`, each read written in it, a lambda written
  there included, goes out as a `$sub`. Its first reply is the value used. A call to another
  function is a `$sub` to it, with the call's args.
- A plain call sends plain reads.
- The `$sub`s belong to the subscription being answered: each subscriber, and each set of
  args, has its own.
- Every `$sub` is kept as sent (`to`, op, args, `id`) at both ends while it is open: by its
  subject, to evaluate again and publish; by its sender, to send its `$unsub`. Always: a
  dependency its sender doesn't keep can't be ended, and leaks.
- A dependency publishes: the body is evaluated again and its result published. The
  dependencies read this time are compared with the last, each by its `to`, op and args: one
  read both times is kept and nothing is sent, one read only before is sent `$unsub`, a new
  one is sent `$sub`. A kept one's value is its latest reply, held with the subscription.
- Every evaluation publishes, changed or not.
- A function sent `$unsub` sends `$unsub` to that subscription's dependencies.
- Turns are open (T2), so a dependency can publish, or the subscriber leave, while a body is
  being evaluated (the note's "Ordering"). Per subscription: one evaluation at a time, a
  publish during one causing one more when it ends; dependencies compared when an evaluation
  ends; an `$unsub` during one ends it, publishing nothing and ending every dependency it holds
  or has just opened.

Tests name the messages: a dependency whose address is made in the body, one that leaves and
one that joins as a cell changes, two subscribers with different args, the `$unsub`s a
leaving subscriber causes, and a dependency that publishes while the body is being evaluated.

## Decisions

- A read made after the subscriber has left, mid-evaluation, goes out plain: nothing is opened
  that would need ending. Every evaluation publishes; its reply goes out before the compare's
  `$unsub`s.
