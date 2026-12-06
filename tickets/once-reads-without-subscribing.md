---
created: 2026-12-04
commit: https://github.com/cambistry/brevity-lang/commit/3842bb689762f4ba95d8ce38c8edb93f41a363f1
---
# `once` should read without subscribing

Of the reactive-reads sequence (`notes/reactive-reads-2026-12-04.md`, "`once`"). After
`a-read-made-answering-a-sub-goes-out-as-a-sub`, which makes every read in a subscribed body
live.

```brevity
@rows = { map slugs, (slug) -> once(tickets["#{slug}.md"].title) }
@fn = (args) -> once { … }
```

Want, on js, erlang and rust:

- `once(expr)` and `once { body }`: the reads written inside go out as plain reads, whoever
  asked. A captured cell and a call count: `{ total * once(rate) }` follows `total` only.
- `once` is reserved.
- A closure written inside is its own function: subscribed to, its reads are live unless it has
  a `once` of its own.
- A function whose body is `once { … }` rejects `$sub` and `$sub.`, `unhandled` (the user, 2026-12-06). One that reads nothing subscribable is refused too, once that can be decided: `a-function-that-reads-nothing-subscribable-refuses-sub`.

The spellings considered and not taken are in the note.

## Rejected 2026-12-06

Incorrectly specced: "a function whose body is `once { … }` answers a `$sub` once". `once` before a function body should reject `$sub` and `$sub.`.

Answered by 3842bb68 (once-reads-without-subscribing).
