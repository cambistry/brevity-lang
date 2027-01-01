---
created: 2027-01-01
blocked: design
---
# Type forms should take the `=` prefix, and a tuple of slots' types be headed `"="`

Child of `wire-values-carry-their-types-in-their-heads`; first.

Today: a type form leads with `%`, and the slots' types of a function's args and reply are a bare array,
one slot bracketed: `['%f', { args: ['Integer', ['%opt', 'Text'], { k: 'Integer' }], re: ['Integer'], writes: false }]`
(src/type_enc.js, src/fn_forms.js, src/codegen/fn_signature.js, src/codegen/ty_tags.js, the service document's
`sigTy`, src/service_shape.js).

Expect (`notes/wire-values-carry-their-heads-2027-01-01.md`, "Type forms take `=` for `%`"): `=t`, `=or`, `=opt`, `=f`; a tuple of slots' types
written as a tuple value is, `"="` heading two or more, the named part last, one collapsing, none `[]`:
`["=f", { args: ["=", "Integer", ["=opt", "Text"], { k: "Integer" }], re: "Integer", writes: false }]`. A rest's
run (`%many`) takes `=many`. Front tests of the forms: a function's type, a term's definition, the document.

Decide first (the note's Open 2, the user's): the service document's overload list
(`$new: [{ args, re, writes }, …]`, an op's clauses), under "brackets are a type frame".


## Decisions

- **The document writes each op as its `=f`** (the user, 2027-01-01; the note's "The service document writes
  each op as its `=f`"): one form, its profiles as operands, in order. `$new: ["=f", { args: "Integer", re: ":C",
  writes: false }]`, `go: ["=f", { … }, { … }]`. Clause `args`/`re` collapse; a term's definition is its slots'
  types as a tuple (`":Widget": ["=", "Text", "Text"]`, `":P": "Integer"`).
