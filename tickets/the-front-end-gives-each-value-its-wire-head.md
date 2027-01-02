---
created: 2027-01-01
blocked: design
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

## Blocked (2027-01-01)

Central design (the wire): my reading of the note goes to the user before code. Today the tree gives each
slot its tag (`slotTag`: `static`, or `value` with `members` read off the value at run time; src/slot_tags.js),
and each target writes it as `ty`. Tags today, from the tests: `re: 2, ty: ':P'` (a term of one field),
`re: { k: 1 }, ty: ':P'` (named fields), `re: '#<:Box:1>', ty: ':Box'`, `re: '#<:>', ty: '*'`,
`re: '#<:[k]>', ty: '*Text'`, `re: '/+4=', ty: 'Blob'`.

The reading, each for the user to confirm or correct:

1. **A term's head frame never collapses:** a term of one field is `[":P", 2]` (today `re: 2, ty: ':P'`); of
   named fields `[":P", { "k": 1 }]`; mixed `[":T", 1, { "k": 2 }]`; of none `[":Dot"]`. Only a tuple collapses.
2. **Every non-scalar is headed wherever it stands:** a tuple's slot, a named part's value, a List's element,
   a term's field, a Map entry's key and value. `re: ["=", [":Point", 2, 3], { "xs": ["List", 1, 2] }]`; a
   `List[Point]` is `["List", [":Point", 1, 2], [":Point", 3, 4]]`, each element headed though the List is typed.
3. **A slot of a union or `Anything`** takes its head from its value at run time, among the members the tree
   lists (as `ty` is picked today); a scalar member is bare, `null` bare.
4. **References:** a class instance `[":Box", "#<:Box:1>"]`, an actor or a service held by interface `["*", "#<:>"]`,
   a cell `["*Text", "#<:[k]>"]`, a function value its `=f` head; a Blob `["Blob", "/+4="]`; an empty List
   `["List"]`, an empty Map `["Map"]`, a Map entry `["=", k, v]`.
5. **This child's scope** (process; default unless the user says otherwise): the tree gains each slot's head
   beside `slotTag` (a new contract field, front tests per kind and place); codegen keeps writing `ty` until
   its runtime's child, which switches to the head and drops `slotTag`. The suite stays green here.

Done: nothing; no code. Next: the answers in place of this section, then the field in src/slot_tags.js (or
beside it) and its front tests: an op's args, a reply, a send's args, a published cell, a subscription's push.

## Response to blocker (the user, 2027-01-01)

1. Confirmed: a term's head frame never collapses; collapsed it would be indistinguishable from a string. A
   term of no fields (`term Empty()`, `[":Empty"]`) has no use yet; a symbol or atom would be `["=atom", "name"]`.
2. Confirmed, for this iteration.
3. Confirmed.
4. Confirmed: today's `ty` string at the head.
5. Open: the user asked which is read after this child. Answered: `ty` alone; the head field is read only by
   front tests until each runtime's child. Alternative offered: fold this child into the js child.

