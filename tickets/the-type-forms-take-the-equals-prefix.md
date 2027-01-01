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

## Blocked (2027-01-01)

Waits on the note's Open 2, the user's (central design: no default).

Today the document writes each op as a bare list of clause objects (src/service_doc.js `section`/`signature`):
`public: { $new: [{ args: ['Integer'], re: [':C'], writes: false }], go: [{ …clause 1 }, { …clause 2 }] }`.
Elsewhere an overloaded function type is already one form, its profiles as operands
(src/type_enc.js:172, `fnOf = (signatures) => ['%f', ...signatures]`; 12-24 note, "A function type is its
signatures in order, tried in order"). A bare list of objects breaks "brackets are a type frame".

Options:
- **A (leaning): each op is its `=f` form,** one profile or several: `$new: ["=f", { args: "Integer", re: ":C", writes: false }]`,
  `go: ["=f", { … }, { … }]`. The document and a function value's head share one form; order kept.
- B: `=or` of single-profile `=f`s. Reads as an unordered union, and overloads are tried in order.
- C: a form of the document's own (e.g. `=ops`-like). A second name for what `=f` already says.

Follows from the note either way, not a question: clause `args`/`re` collapse (`re: [':C']` to `re: ':C'`), and
a term's definition is its slots' types as a tuple (`':Widget': ['Text', 'Text']` to `["=", "Text", "Text"]`,
`':P': ['Integer']` to `"Integer"`).

Done: nothing; no worktree. Next: the answer in place of this section, then the rename in type_enc.js,
fn_forms.js, fn_signature.js, ty_tags.js, service_doc.js, service_shape.js, and front tests.
