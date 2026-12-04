---
created: 2026-12-04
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

## Blocked

Waits on `a-lambda-s-call-to-another-actor-sends-and-replies-wrong` (filed 2026-12-04, Queued
ahead): a lambda calling another actor is broken on every target even on a plain call, and this
ticket's case is a lambda (`List.map(@keys, (k Integer) -> Svc.s.add(k, by: 10))`).

Done on `t/a-read-made-answering-a-sub-goes-out-as-a-sub` (`WIP:` commit), **js only**:
- `src/codegen/javascript/classes.js`: a `$sub` is answered through `#_answer` (one evaluation
  at a time per subscription record; `running`/`again`; dependencies compared in its `finally`);
  `#_read` (in the dispatch arms, `this.#send(` is rewritten to `this.#_read(_bv_ans, `) sends a
  read as `$sub` to `<to>:<op>` (or `to` for `$get`), keyed `to|args`, held in `sub.deps`, first
  reply resolves the read, a later one calls `#_republish`; `!`/`.`/`$`-ops (but `$get`) and
  local `#<:…>` addresses stay plain sends; `#_selfRead` threads the evaluation (`_ans`) into
  local calls and lambdas through `#selfSend`; `$unsub` of the subscription ends its deps
  (`#_endDeps`), or the running evaluation does when it ends; a persistent pending's `ex` calls
  its `onEx`. `statements.js`: cell and entry replays go through `#_answer`.
- Decided: a read made after the subscriber has left, mid-evaluation, goes out plain (nothing to
  end later). Every evaluation publishes; the reply goes out before the compare's `$unsub`s.
- `__tests__/keywords/reactive_reads.test.js`: 7 cases; on js 5 pass. "a subscriber that leaves
  while the body is evaluated" needs its expectation changed to the decision above (the second
  read goes out plain: `{ op: 'n', to: './svc:s' }`, then only `get`'s `$unsub`). The map case
  waits on the bug. `__tests__/keywords/zz_probe.test.js` is a scratch probe: delete it.

Next: fix the test above; port to erlang and rust (their `$sub` prologues and cell replays are
in `src/codegen/erlang/program.js` `genSubscribePrologue`, `src/codegen/rust/handlers.js` and
`program.js`, beside the `$unsub` work of `unsub-ends-a-subscription`); add the note's "a read
made after the subscriber leaves goes out plain" to `notes/reactive-reads-2026-12-04.md`.
