---
created: 2026-12-26
---
# A Map keyed by addresses should be rebuilt, and warned of, where it leaves its actor

notes/map-and-collection-literals-2026-12-26.md, "Keys". After
`a-map-keyed-by-any-value-by-its-canonical-encoding`.

Today: (once that lands) an address can't be a Map's key.

Expect:
- An address as a key, by its absolute spelling: an actor held by a live handle (JS `_receive`)
  keyed by its address, a function value by its address.
- A Map sent to another actor, in one `.bv` file too, has its keys re-spelled as any value's
  addresses are (promotion), and its table rebuilt on arrival. A runtime flag lets a Map whose
  keys could be addresses and aren't skip the rebuild.
- A compile warning (`src/warnings.js`) where a Map leaves its actor (an arg, a reply, a cell's set
  to another) and its key type can hold an address (an actor's type, a function type, `Anything`,
  a union or a term holding one): `'m' is a Map keyed by addresses: sent to another actor, its
  keys are re-spelled and its table rebuilt on arrival`. None for a Map kept in its actor, or for
  addresses among its values.
- Runtime tests on every target: an address-keyed Map sent out and back finds its entries.
