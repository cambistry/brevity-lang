---
created: 2026-12-04
---
# Design: where the `&` read-only sigil stands, and where it goes

A survey and a decision, no code.

Today: `&` has meanings in the notes, in the compiler and in tickets
that were settled at different times, and the reactive-reads discussion (2026-12-03/04) raised
three more uses.

Expect: one dated note in `notes/` that says what `&` means in each position,
which of those are built, and which proposals are taken or dropped.

## What to survey

- **Notes.** `capability-sigils-2026-05-06.md` and `capability-sigils-2026-05-16.md` (`&x` a
  live read-ref, "the degenerate case of `{}`"; a value, `&x` and `{x}` as the three ways to fill
  a field or an argument; the write spelling `&+` "not settled").
  `files-as-addressed-values-2026-11-25.md` (`x &Map[…] = Dir(…)`, a live read-only binding) and
  what `file-views-and-codecs-2026-11-27.md` left of it. Later notes win: grep for any since.
- **The compiler and tests.** `&T` params, `&f` as a reference to a function (`sub` handlers),
  and whatever else `&` lexes as (`src/lexer.js`), on each target.
- **Tickets.** `ref-params-hold-an-address`, `a-ref-param-holds-a-granted-address-across-functions`,
  `design-a-read-only-file-view`, `declared-read-only-public-fields-name-expr`.

## Questions from the reactive-reads discussion

1. **`&` on a read inside braces**, `{ map slugs, (slug) -> &tickets[k].title }`. Today, inside `{ }`,
   every read through an address is live already, so the `&` says nothing. Decided for now (the
   user, 2026-12-04): no change from what the compiler does today. Settle here whether it is an
   error as decoration, or allowed.
2. **A derived read-only cell**, `x &T = { … }`: storage on the actor, kept in step with what
   its braces read, where `x = { … }` today is a function that stores nothing. Proposed by the user, not built;
   not ruled in or out.
3. **A live reference held in a structure**, a list element or a field `&Text`, subscribed while
   it is held. Raised and set aside: a read inside braces going out as `$sub` covers the case it
   was for.
4. **A one-shot read inside braces**: the opposite of 1, a read that isn't listened to. In
   strings and element content `#{ }` is the snapshot form (`scoped-styles-2026-11-09.md`), and
   the capability-sigils note has a deliberate snapshot "served by optional `as`". Whether either
   reaches a read inside a `{ }` closure is open.
