---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/23182260a02a6ee21975136b4f28198d21c5700f
---
# Type encodings should be built and read in one module

First of three implementing `notes/opre-tagged-forms-2026-11-24.md`. Next:
`unions-optionals-and-functions-use-tagged-forms`, then
`generics-and-shapes-use-tagged-forms`.

Today: the encoding's forms (`{ '%or': … }`, `{ '%opt': … }`, `{ '%fn': … }`, `{ '%t': … }`) are
built and inspected by hand across the compiler: `src/opre_types.js`, `src/service_doc.js`,
`src/validate.js`, `src/type_namespaces.js`, `src/as_check.js`, `src/return_shapes.js`,
`src/type_names.js`, `src/codegen/fn_signature.js`, beside the helpers in `src/type_enc.js`. The
hand-written documents spell them out too: `src/codegen/browser/dom_documents.js` (about 580),
`opre/file.mjs`, `opre/dir.mjs`. (`src/codegen/fn_signature.js` already writes a reply union as
`['%or', …]`.)

Want: every encoding is built by constructors and read by predicates and accessors in
`src/type_enc.js` (a union, an optional, a function's signatures, a generic's name and
parameters, an anonymous shape), and nothing else names a `%` form. The hand-written documents
are built with the same constructors.

A refactor: no output changes. The two tickets after it then change the forms inside
`type_enc.js`.

Done when: no file outside `src/type_enc.js` names `%or`, `%opt`, `%fn` or `%t`; every service
document, `ty` tag and generated program is unchanged; the full suite is green.
