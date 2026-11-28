---
created: 2026-11-28
---
# An empty clause list should keep its declared type

Today: `shape (Integer) -> (Text) = []` (or `= Function()`) parses to a bare empty overload,
`{ type: 'FunctionDecl', name: 'shape', params: [], body: [], emptyOverload: true }`. The type is
parsed and dropped (`parseTypedAssign` in `src/parser.js`), though its comment says the list is
"typed by its declaration, which `f << …` appends to". So any type compiles there:
`shape (Integer) -> (Text Text) = []` has the same AST.

Want: the declaration's type stays on the node, and each clause `shape << …` appends is checked
against it (its params take what the type takes; its reply is what the type gives). A clause that
doesn't fit is a compile error. Every target.

This holds under either reading of what a function type promises of a list
(`design-what-a-function-type-promises-of-a-list-bound-to-it`), so it waits on no design.

Found by the mutation test (`__tests__/syntax/mutation.test.js`, seed 1) while doing
`an-as-clause-is-written-without-self`.
