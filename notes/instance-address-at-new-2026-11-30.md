# An instance's address from `new` — 2026-11-30

Follows `from-names-the-sending-scope-2026-11-29.md` ("an instance's ID is made when `new` is
called"), which leaves these open. Defaults taken in
`a-class-s-calls-come-from-its-construction-or-its-instance`; the user may revisit them.

## Decisions

- **A reply reaches an instance from `new`; a request, once it's published.** Its construction
  sends from `:Class:ID`, so a reply to that address (or a scope under it) reaches it at once.
  A request to it is refused until it's published: by `$new`'s reply, or as it first leaves
  (`class-of-and-self-return-2026-11-23.md`). An actor built in-process and kept there stays
  unreachable to others, as before.
- **A failed construction uses up its ID.** The ID was made as `new` was called; the next
  instance takes the one after it. The failed one's address answers nothing.
- **Each actor numbers its own requests.** A file actor and each instance, singleton and class
  block count from 1. A reply is matched by its `to` and its `id`: the `to` is the request's
  `from`, which tells apart two requests with the same id. A block relaying for an extender
  (`from` the block) uses the block's count.

## Why

- Replies must reach construction (the spec's reason for an ID at `new`); requests needn't, and
  keeping them out leaves an in-process actor private until it's handed out.
- Reusing a failed ID would make an address name two actors over time.
- No file-actor renumbering means no shared counter; `to` is what makes ids local.
