---
created: 2026-12-18
assigned: Chriss-Mac-mini
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-bind-is-one-node-its-type-always-set
---
# A bind is one node, its type always set

Every name is typed (notes/every-name-is-typed-2026-12-08.md; typed-tree-2026-12-09.md), but a
bind is two node kinds, `TypedAssign` and `Assign`, and the split is by the source text (a type
written or not), not by whether the name has one. It isn't even that consistently: in a body
`x = 5` is an `Assign`; at file level every bind is a `TypedAssign`, with `typeName: null` when
none was written (src/parser.js:4753). Code that reads the node kind as "typed" goes wrong: the
rebind check (`bindName`, src/validate.js:5056) took a file-level `g = 5`'s empty `typeNameEnc`
as its type, and `g = 5`, then `g = 6`, is "internal: 'g' was bound with no type"
(`a-value-bound-again-at-file-level-is-an-internal-error`, Exterminate, which can be fixed in
one line ahead of this).

Decided (the user, 2026-12-18): one `Assign`, always typed.

## Want

- **One node for a bind,** `Assign`: its type always set once the checks have run; whether it
  was written is a field (`declared: true`), since a written type is the declaration the value is
  checked against and errors are worded from it, and an inferred one comes from the value.
- The parser makes the one node, with the written type when there is one; the checks fill in the
  inferred type where none was written, before anything else reads it. Every check and every
  target reads one field, never empty; an empty one is refused at that one place.
- `TypedAssign` gone from src/ (about 310 references, and `Assign` about 220, in 47 files: the
  parser, validate, and the js, erlang and rust generators). AST field names stay structural
  (memory/compiler.md).
- No behaviour change: the full suite on every target, unchanged. The file-level rebind shapes
  (`g = 5`, `g = 6`; one read by a function between) as tests if the bug ticket hasn't added them.

## Done

- **One node,** `Assign` (src/ast.js `assign`, `declaredBind`, `undeclaredBind`). `declared: true`
  marks a bind whose type is the declaration its value is checked against: written (`n T = …`), or
  given by a pass as if written (a held actor's `b = Box()`, typed by `typeBind`, as `main` made
  it a `TypedAssign`). `TypedAssign` is gone from src/ and the tests.
- **Its type always set:** `typeEveryBind` (src/validate.js), at the end of the checks, gives each
  bind with none its binding's type (src/typing.js), or for one a pass made after the typer, its
  value's; one with neither is refused there, the one place (`internal: … bound with no type`). A
  bind a pass marked declared without a type is undeclared there.
- **File level:** every bind there is a cell, typed or not (src/parser.js, an inner `use`'s
  binding excepted); the loops over a file's or a type block's `constructorBody` take every bind
  (validate's construction and state-type checks, type_namespaces' constants, flatten_classes).
- The untyped codegen paths remain, keyed on `declared`: moving each target onto the binding's
  type is `codegen-reads-a-param-s-and-a-bind-s-type-from-its-binding`; the held actor's bind is
  `a-typed-bind-of-a-held-actor-is-lowered-once`.
- Tests: `__tests__/types/bind_node.test.js` (every bind typed after the checks, which are
  declared, in a body and at file level). The file-level rebind shapes were already tested
  (`__tests__/operators/file_level_rebind.test.js`, from the bug ticket).

### Probed

Generated code, `main` (7e0e5e4f6) beside the branch, compiled from the same sources; each shape
compiles on both.

| Shape | js | erlang | rust |
|---|---|---|---|
| handler: typed, untyped, rebind | identical | identical | identical |
| guard (`if … { return … }`) and tail | identical | identical | identical |
| file level: `g = 5`, `h Integer`, rebind read by a function between | identical | identical | identical |
| a class's function; `b = Box(3)` and `c Box = Box(4)` | identical | identical | identical |
| a lambda's binds, a capture | identical | identical | identical |
| a function as a value's whole; a named field of a call | identical | identical | identical |
| a flattened class (`t = Tally(10)`, `a Integer = t.bump!(k)`) | identical | identical | identical |
| a type block's constants, private typed and public | identical | identical | identical |
| destructure into binds, then a typed bind of one | identical | identical | identical |
| deferred send beside a bind | identical | identical | identical |
| an inner `use`, its binding called | identical | identical | identical |

Not run: identical code settles each. Not probed: browser (the js target's code, run in a page).
