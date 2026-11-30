---
created: 2026-11-26
---
# A subscription's updates should name their sender, on every target

Subscribing from outside to a public class-block cell, `$sub` to `:P:count`, then writing it:

- JS sends the update with `from: ':P'`, as it sends the first value.
- Rust sends the update without a `from`.
- Erlang sends no update at all: only the first value.

Through a child class block (`$sub` to `:Q:count`, an inherited cell, forwarded to `P`'s block),
JS names `:Q`, and Rust and Erlang send the update without a `from`.

Settle whether an update carries `from` (the address subscribed to), make every target send it
the same, and fix Erlang's missing update for a direct `$sub`. Then tighten the
`expect.objectContaining` in `__tests__/classes/class_singleton.test.js` ("class blocks inherit
by delegation — from outside") to the exact message.

## Decision (the user, 2026-11-29)

- Every message of a subscription carries `from`: the first value and each update.
- `from` is the address subscribed to, the cell included: `$sub` to `:Q:count` answers
  `from: ':Q:count'`, though the cell lives in `P`'s block. Today the first value says `:Q`.
- A file-level cell's subscription (`to: ':a'`) gets `from: ':a'` by the same rule.
- Whether other replies (`$get`, `$set`, a call) name their member in `from` the same way is
  `design-a-reply-s-from-names-the-member-it-came-from`; until then they're unchanged.

Note: `notes/subscription-from-names-the-cell-2026-11-29.md`.
