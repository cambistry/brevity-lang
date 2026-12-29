---
created: 2026-12-23
---
# Decide: each `Anything` tag left in a runtime

Left by `ty-is-the-one-type-field` (2026-12-23).

Today: its codegen reads all take `ty`; three places still write `Anything`, each a rule no type on
the tree settles. Their allowlist entries (`__tests__/codegen/decides_nothing_allowlist.json`) name
this ticket.

Expect: not decided, for any of the three.

Today: what each does now, with what's to decide:

- **A write's reply to a structured cell** (`_bv_write_of`, JS `src/codegen/javascript/runtime/wire.js`;
  Erlang `bv_write_in_`, `src/codegen/erlang/preambles.js`; Rust's counterpart). `$set`/`$update`
  replies `#<:c>` tagged `*` + the written value's tag. A string tag gives `*Integer`; a
  structured one (a List's `["%t","List",…]`, a tuple's slots) gives `*Anything`, on every target.
  Decide: how a ref to a structured type is spelled on the wire. That is wire design: the user's call.
- **A host value the browser replies** (`hostTag`, `src/codegen/browser/runtime.js`). A value from
  the page that isn't null, Text, a number, a truth or an address is tagged `Anything`. It comes
  from outside the program, so it has no type on the tree. Decide: what the page's objects are
  typed as, or that they're refused.
- **A generic param's in-process guard** (`valueFitType`, `src/codegen/enc_names.js`). A param
  whose type has a type parameter isn't checked against an in-process value (`'Anything'`, no
  guard). Decide: whether a generic's bound is checked, and lower the guard's type in the front
  end.
