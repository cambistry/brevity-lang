---
created: 2027-01-01
---
# The front end should give each value its wire head

Child of `wire-values-carry-their-types-in-their-heads`, after `the-type-forms-take-the-equals-prefix`.

Today: the lowered tree carries each slot's wire tag (`slotTag`, src/tree_contract.js;
`values/slot_tags.front.test.js`), and each target writes it as the message's `ty`.

Expect: the tree says, for each value it sends or replies, its head as `notes/wire-values-carry-their-heads-2027-01-01.md` has it: `"="` for a tuple of two
or more, the type for a List, Map, term, Blob, Type value and reference, the `=f` form for a function
value, none for a scalar; inside a List, each element's own. Decided once in the front end
(notes/codegen-decides-nothing-2026-12-22.md): a target writes what the tree says, and reads an arriving
value's head by one rule shared by the runtimes. Front tests by contract, each kind in each place: an op's
args, a reply, a send's args, a published cell, a subscription's push.
