---
created: 2026-11-29
---
# A class's calls come from its construction or its instance

Spec: `notes/from-names-the-sending-scope-2026-11-29.md`, "Requests". Part 4 of
`spec-change-from-names-the-calling-scope-won-t-do`; after parts 2 and 3.

Want, on js, rust and erlang:

- An instance's ID is made when `new` is called, before its constructor runs (today some
  targets number an instance as its construction ends, or as it first leaves).
- During construction, every request the constructor or a function it calls sends comes from
  the bare instance address, `:Class:ID`; a subclass's construction, `super()` and the parent's
  body included, from `:Sub:ID`. A layer built by `super()` reaches it there, by `as`.
- After, an instance's function sends from `:Class:ID:fn`.
- Inside an instance the same rules nest: `:Class:ID:Actor`, `:Class:ID:Sub:ID`,
  `:Class:ID:Sub:ID:fn`.
- A class's call relayed through its file actor goes out under the class's scope, and its reply
  comes back to it by that address: no renumbering (js `_outerFwd`, erlang `bv_outer_call_`).
  Rework `fix-reactive-interpolation-in-a-self-as-element-clause`'s erlang hole relay to match.

## Decisions

Defaults taken, in `notes/instance-address-at-new-2026-11-30.md`: a reply reaches an instance
from `new`, a request once it's published; a failed construction uses up its ID; each actor
numbers its own requests, and a reply is matched by `to` and `id`.

The erlang hole relay named above is on the parked branch, not `main`; it's reworked to match
when that ticket resumes.
