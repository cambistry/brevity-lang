---
created: 2026-11-27
---
# Design: call a type namespace function of a type from another file

Today: a type's namespace functions (a-type-declaration-carries-a-namespace-of-functions) work
in the file that declares the type. The service document doesn't publish them, so a file that
imports the type can't call `Item.label(t)`.

Expect (decided, notes/type-namespaces-settled-2026-11-27.md): the functions run in the declaring
file; a call is a message there; the code doesn't exist in the importing file.

Decide: how the document publishes a type's functions (an entry under the type in `__types`?),
and the op a call sends: its selector (e.g. `~Item.label`, `Item.label`, or an address under the
type, `:Item:label`) and who may call it (anyone holding the type's file, or only its importers).

Then build it on every target, with tests in __tests__/types/type_namespaces.test.js.
