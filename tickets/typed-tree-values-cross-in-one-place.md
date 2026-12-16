---
created: 2026-12-15
---

**Folded back into `typed-tree-js-values-describe-themselves`** (the user, 2026-12-15: one probe
run for all of it).
# Typed tree: each target's values cross in one place

Follow-up of `typed-tree-js-values-describe-themselves` (js and erlang), which made values describe
themselves (decision 7 of `notes/typed-tree-2026-12-09.md`) and left decision 8, one conversion each
way, for this ticket.

Today each value is put in its wire form where a reply or an arg is built, and again on the way
out:
- **js:** `wireValue`, `argWireVal`, `genReBody`'s per-slot forms (`posWire`, held then wired by
  `genReWire` in a handler; wired in place in a private function's body and a packed `return`),
  and the runtime's repeats (`#send`, `#fire`, `#childSend`, `#sendNew`, `#_wireOwn`,
  `_bv_wire_lists`, `_bv_reply_of`).
- **erlang:** `bv_to_wire` per reply site (`erlTypeWireWrap`), `genReplyFieldWire` (held then wired
  for a one-value reply only), the reply chain (`bv_wrap_reply_`, `bv_text_out_`,
  `bv_under_payload_`, `bv_wire_own_`), the shape guesses (`bv_wire_split_`, `bv_type_tuple_`,
  `bv_object_untyped_`).
- **rust:** the same split for a one-value reply (`genRustReWireOne`); the rest is
  `typed-tree-rust-values-describe-themselves`'s.

Want: one conversion out (a value to its JSON and its tag, by what it is) where a message leaves
the process, and one in; inside, an own call carries values unconverted (that ticket's decision).
The per-site forms and the runtime's repeats go. An actor held remotely a value of its own
everywhere, not only in a slot of `Anything` or a union (`BvAddr`, `bv_dyn`).

The reply-shape report, no row worse; `npm run test` green.
