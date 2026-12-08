---
created: 2026-12-07
commit: https://github.com/cambistry/brevity-lang/compare/main...t/the-browser-project-fails-34-tests-on-main
---
# The browser project fails 34 tests on main

Found on `the-browser-s-element-actors-refuse-an-op-with-args-and-no-ty` (main 0881d998):
`jest --selectProjects=browser` fails 34 of 6192, the same on that branch. `npm run test` doesn't
run the browser project, so nothing reported them. The first seen (`implicit_return`, `...args`
spreading a tuple) reply `ex: { spreadNoParens: 'error' }` where js replies the tuple.

The failing tests, by file and name:

```
classes/return_actor_call.test.js :: returning an actor call — bound by its shape first named
classes/return_actor_call.test.js :: returning an actor call — bound by its shape first positional
core_types/object_arg_wire.test.js :: a tuple in an arg comes in so
core_types/object_arg_wire.test.js :: a tuple in an arg goes out as its entries, tagged by its shape
core_types/object_names.test.js :: a tuple's names, sorted on the wire a reply's named fields
core_types/object_names.test.js :: a tuple's names, sorted on the wire a tuple built in reverse order
core_types/object_names.test.js :: a tuple's names, sorted on the wire a tuple in a field
core_types/object_names.test.js :: a tuple's names, sorted on the wire a tuple, a positional value last among an op's args
core_types/object_names.test.js :: a tuple's names, sorted on the wire a tuple, a positional value the one arg of an own call
core_types/object_reply_built.test.js :: a tuple built in a reply bound typed by its shape
core_types/object_reply_named.test.js :: a tuple a reply holds, its named values a named value is there, read by its name
core_types/object_reply_named.test.js :: a tuple a reply holds, its named values and one holding null, there, holding null
core_types/structure_literal.test.js :: RHS object literal s (Integer, Integer) = (a, b) — typed by its shape
core_types/structure_literal.test.js :: a tuple in parens on a bind typed: x (Integer, Integer) = (1, 2)
core_types/structure_literal.test.js :: a tuple in parens on a bind typed: x (a: Integer) = (a: 1)
core_types/tuple_parens.test.js :: parens build a tuple a field read by name, bound with its shape or without
core_types/tuple_parens.test.js :: parens build a tuple in a bind and an argument
core_types/tuple_spread.test.js :: spread and rest build a changed tuple a named rest, of a value or a call's reply, and a copy
core_types/tuple_spread.test.js :: spread and rest build a changed tuple a spread in a bind: added, merged, positionals concatenated, the last name winning
core_types/tuple_spread.test.js :: spread and rest build a changed tuple a spread in an argument and a list element
destructure/object_values.test.js :: a tuple held or given as a param, destructured a param, given a local
destructure/object_values.test.js :: a tuple held or given as a param, destructured a param, given one held at file level
destructure/object_values.test.js :: a tuple held or given as a param, destructured held at file level
functions/implicit_return.test.js :: implicit return — spread (...args) — spreading with parens
functions/implicit_return.test.js :: implicit return — spread ...args — spreading a tuple
functions/lineal_form.test.js :: lineal function — a reply bound whole result assigned as a whole tuple, then destructured
functions/return_object.test.js :: returning a tuple built here spreads its fields a tuple among several values stays one value
functions/return_object.test.js :: returning a tuple built here spreads its fields a tuple param returned whole
functions/return_object.test.js :: returning a tuple forwards a reply implicit r in a lambda
functions/return_object.test.js :: returning a tuple forwards a reply implicit r — names reach the caller
functions/return_object.test.js :: returning a tuple forwards a reply return r — names reach the caller
types/type_coercion.test.js :: type coercion — runtime a named tuple as — values in this file — a named tuple in a named field goes out in wire form
types/type_coercion.test.js :: type coercion — runtime a tuple as — values in this file — a positional tuple in a named field goes out in wire form
types/type_coercion.test.js :: type coercion — runtime a tuple as — values in this file — as a shape binds the whole reply
```

Tests: the browser project green, and a way it gets run when browser code or the shared
tests change.
