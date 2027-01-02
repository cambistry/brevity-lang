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

## Decisions (the user, 2027-01-01)

1. **A term's head frame never collapses:** one field `[":P", 2]`, named `[":P", { "k": 1 }]`, mixed
   `[":T", 1, { "k": 2 }]`; collapsed it would read as a string. A term of no fields (`term Empty()`,
   `[":Empty"]`) has no use yet; a symbol or atom would be `["=atom", "name"]`.
2. **A container's head takes its element's type** (revised by the user; the note's "A head may take its
   element's type"): `[["List", ":Point"], [1, 2], [3, 4]]`, `[["List", "Integer"], 1, 2]`,
   `[["Map", ["=", "Text", "Integer"]], ["a", 1]]`; each element drops its own head. Narrowing is in this pass: an
   element or slot of `Anything`, a union or an optional keeps its own head
   (`[["List", "Anything"], 1, [":Point", 1, 2]]`); `["Map", "="]` a map of anything. Every other non-scalar is
   headed wherever it stands (a tuple's slot, a named value, a term's field). The head is the **declared**
   type, decided statically; an element is its frame's operands, one bare (`[["List", ":Box"], "#<:Box:1>"]`,
   `[["List", ":P"], 2, 3]`); a tuple's slots' types supply each slot's head (`["Map", ["=", "Text", ":Point"]]`:
   `["a", [1, 2]]`). A slot takes its type's subtypes (Integer < Decimal, Integer < Float). The note's "Where a type
   is read" and "A slot takes its type's subtypes".
3. **A slot of a union or `Anything`** takes its head from its value at run time, among the members the tree
   lists; a scalar member and `null` bare.
4. **References:** today's `ty` string at the head: `[":Box", "#<:Box:1>"]`, `["*", "#<:>"]`, `["*Text", "#<:[k]>"]`;
   a function value its `=f`; `["Blob", …]`.
5. **Scope** (the user: "proceed"; the default): the tree gains each slot's head beside `slotTag`, read by front
   tests; codegen keeps writing `ty` until its runtime's child, which switches to the head and drops `slotTag`.


## Blocked (2027-01-02)

The form of the head field in the tree decides what each runtime's child builds. Two readings:

**A. The declared type, in the wire's grammar.** `slot.head = ['List', ':Point']`, with the file's terms'
definitions beside it (the document's `types`). Each runtime frames a value by walking it against the type:
a scalar bare, a term its head and its fields by the definition, a List its head and each element's operands,
narrowing where a type isn't one type. Small in the tree; the framing rule is written in each of the three
runtimes.

**B. A frame plan, lowered from the type** (leaning): every choice made in the front end, the runtimes
interpreting a small fixed plan:

| Plan | Written |
|---|---|
| `null` | the value bare (a scalar) |
| `{ head: ':Box', atom: true }` | `[":Box", "#<:Box:1>"]` (a reference, a Blob, a function value, a Type value) |
| `{ head: ':P', term: ':P' }` | `[":P", …fields]`, each field by the file's plan for `:P` (a table; terms may recur) |
| `{ head: ['List', ':P'], each: { head: ':P', term: ':P' } }` | `[["List", ":P"], 2, 3]`, each element its operands |
| `{ head: ['Map', ['=', 'Text', 'Integer']], each: { head: '=', slots: [null, null] } }` | `[[…], ["a", 1]]` |
| `{ value: [['Integer', null], [':P', { head: ':P', term: ':P' }]] }` | picked by the value's kind at run time |
| `{ any: true }` | under `Anything`: the value's own, by its kind, from the file's table of every kind's plan |

An element's operands: a plan with one operand is that operand bare, several bracketed, none `[]`. So a
one-element List inside a List is `[["List", ["List", "Integer"]], [1, 2], 3]`: the note's example writes `[3]`.
