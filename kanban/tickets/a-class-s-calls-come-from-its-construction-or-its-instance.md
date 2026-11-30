---
created: 2026-11-29
---
# A class's calls come from its construction or its instance

Spec: `notes/from-names-the-sending-scope-2026-11-29.md`, "Requests". Part 4 of
`spec-change-from-names-the-calling-scope-won-t-do`; after parts 2 and 3, and after its open
question (a layer's callbacks during construction) is settled.

Want, on js, rust and erlang:

- During construction, every request the constructor or a function it calls sends comes from
  `:Class:~new`; a subclass's construction, `super()` and the parent's body included, from
  `:Sub:~new`. The instance has no ID until its construction completes.
- After, an instance's function sends from `:Class:ID:fn`.
- Inside an instance the same rules nest: `:Class:ID:Actor`, `:Class:ID:Sub:~new`,
  `:Class:ID:Sub:ID:fn`.
- A class's call relayed through its file actor goes out under the class's scope, and its reply
  comes back to it by that address: no renumbering (js `_outerFwd`, erlang `bv_outer_call_`).
  Rework `fix-reactive-interpolation-in-a-self-as-element-clause`'s erlang hole relay to match.
