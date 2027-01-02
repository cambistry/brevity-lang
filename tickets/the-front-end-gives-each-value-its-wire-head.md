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

## Decisions (the user, 2027-01-02)

6. **The head is the declared type in the service document's grammar** ("C"): `slotTag.head`, beside today's
   `tag`, each name spelled as `typeTag` spells it (a dependency's type by its address). One table on the program,
   `heads`, keyed by every name a head in the file uses: a term by its key, its definition as the document's
   `types` writes it; each other name `bare` or `address`. The runtimes implement the grammar alone, one writer
   (`put`) and one reader (`take`) each; codegen emits the head and the table as literals. GraphemeText and Regex
   bare, as Text.
7. **A receiver is headed `"&"`** (the note's "A receiver is headed `"&"`"): a function value, an actor, a cell
   `["&", addr]`; an instance by its maker's value, `[["&", ":Box"], addr]`, nesting; `"&"` one reserved name.
   Declared, so an address slot is static; the `fn` kind goes. A maker known only at run time is not this pass.
8. **`#<…>` and Text's `\#<` escape go** in each runtime's child.


## Done (2027-01-02)

Built in the child's one commit on `t/wire-values-carry-their-types-in-their-heads` (1a44fefd2).

- `src/slot_heads.js`: `headOf(ctx, t)`, a slot's head, its declared type in the document's grammar by
  `wireType` (src/type_enc.js), each name spelled by `typeTag`; `headTable(ctx)`, the program's table.
- `src/slot_tags.js`: every tag the pass makes carries `head` (each `tagOf`, and the dozen tags it builds
  itself: self's `["&", tag]`, a grant's `"&"`, a function value's `"&"`, an `as` clause's, a remote
  construction's args, a Tuple cell's); the program gets `heads`.
- `src/type_enc.js` `wireType(t, how)`: how names are spelled, what a function type and an instance's maker
  are written as; the document's call is unchanged.
- `src/service_doc.js` `termEntries`: one rule for a term's definition, the document's `types` and the table.
- The contract: `Program.heads`; the printer shows a head where it isn't the tag as written
  (`tagged ":~Box" headed ["&",":~Box"]`). Front test `values/slot_heads.front.test.js`; the expectations
  that print a tag updated.

| Declared | Tag (kept) | Head |
|---|---|---|
| `Integer`, `Text`, a term `Pt` | `"Integer"`, `":Pt"` | the same |
| `Map[Text, Pt]` | `["=t","Map",["Text",":Pt"]]` | `["Map",["=","Text",":Pt"]]` |
| `List[Pt]` (a cell) | `["=t","List",[":Pt"]]` | `["List",":Pt"]` |
| `Pt?` | of its value, among :Pt null | `["=or",":Pt",null]` |
| `Anything` | of its value | `"Anything"` |
| `Box` (a class) | `":~Box"` | `["&",":~Box"]` |
| `(Integer) -> (Integer)`, `Actor` | its `=f`; `"*"` | `"&"` |

Table, for `term Pt(Integer, Integer)`, `term Seg(Pt, label: Text?)` and a Blob param:
`{ ":Pt": ["=","Integer","Integer"], ":Seg": ["=",":Pt",{"label":["=opt",["=or","Text",null]]}],
"Blob": "atom", "Boolean": "bare", "Integer": "bare", "Text": "bare" }`: a term's entry is the document's
`types` entry, checked equal.

### Departures, the user's to confirm

- **`atom` beside `bare`:** decision 6 names each other name `bare` or `address`. A receiver needs no entry
  (its head is `"&"`, decision 7), so `address` has no use; Blob and Type are neither bare nor terms (the note:
  `["Blob", "aGVs"]`, `["Type", "Integer"]`), one operand under their head: named `atom`.
- **The `fn` kind stays on `slotTag`** (decision 7 says it goes): the head is static `"&"` for a function
  value, but `ty` is still written from the tag until each runtime's child, which drops `slotTag` whole
  (decision 5).
- **A name neither a term, scalar nor atom is a class's,** its head a receiver's: a dependency's class by its
  address (`./service`), a constructor-clause class (`Shape`), a live Text's `&Text`. Names are resolved
  before this pass (src/type_names.js); a name that is none of these throws.
- **A dependency's class is headed by its address,** its maker, where its tag is its local name: `use GT =
  "GraphemeText"`, `g = GT(…)`, tagged `"GT"`, headed `["&", "GraphemeText"]` (the tag's spelling of a
  dependency whose address is a core type's name, kept as it is).

### Probed

No runtime change: codegen reads neither `head` nor `heads`. Front: every slot place the contract holds
(reply, tail value, param, cell, arg, send, `as` clause, outer set, notify), checked by the updated
printer across the 6,067 front tests. `return self` alone has no slot tag today (its reply is written by
codegen from `selfReturn`), so no head: as before.
