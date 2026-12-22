# A List's tag is its elements' types by position — 2026-12-10

The user, 2026-12-10. Supersedes, in `plover-one-slot-tuple-2026-12-09.md`, the List rows of "`ty`
says what an array is" (`return [5]  re: [5]  ty: ["%t", "List", ["Integer"]]`), "A one-element
List is `[5]` with its List tag", and in "Decided in building it" a mixed List's union element tag,
an empty List's `Anything`, and the browser host's `List[Anything]`. Supersedes, in the same note,
"In `op` it holds one entry per arg tuple, the tag itself for a lone arg" (`op: [123, "$set"]
ty: ["Integer"]`). Companion: `plover-one-slot-inside-2026-12-10.md`.

## The rule

- **No `ty` holds `%or` or `%and`,** within a file or between files. Those forms describe types,
  in Brevity's notation and in service documents. A value is tagged with its own type.
- **A List's tag carries no content type, inside or on the wire.** It is `['%t', 'List', T]`, `T`
  its elements' types by position, a tuple: so one element's is that tag alone, and an empty
  List's has none.
- **A List's elements travel as a tuple,** so a List of one is that element, its tag saying it's a
  List.
- **An op's `ty` is a tuple too:** one entry per arg element, so a single-step op's (every op
  today) is that element's tags alone.

```
return [1, 2]         re: [1, 2]          ty: ["%t", "List", ["Integer", "Integer"]]
return [5]            re: 5               ty: ["%t", "List", "Integer"]
return []             re: []              ty: ["%t", "List"]
return [1, "a"]       re: [1, "a"]        ty: ["%t", "List", ["Integer", "Text"]]
return [[1, 2]]       re: [1, 2]          ty: ["%t", "List", ["%t", "List", ["Integer", "Integer"]]]
live text             re: ["intro ", "#<:template:@0>"]   ty: ["%t", "List", ["Text", "&Text"]]
f(5)                  op: [5, "f"]        ty: "Integer"
f(1, 2)               op: [[1, 2], "f"]   ty: ["Integer", "Integer"]
f(k: 1)               op: [[{ k: 1 }], "f"]   ty: [{ k: "Integer" }]
f([7])                op: [7, "f"]        ty: ["%t", "List", "Integer"]
```

- **`ty: ["Integer"]` beside one value is a bracketed one-slot tuple,** refused as `[5]` is: a
  request with `ex: { op: "bad_op" }`, a reply as malformed.
- **A List type is not a List's tag.** `["%t", "List", ["Integer"]]` stays the notation for the
  type `List[Integer]` (a document's signatures, a declared type); a value's tag is read off the
  value where its message is built.

## Decided in building it

- **The compiler's types are the slot's, a value's tag its own.** Each runtime holds a slot's
  declared type (`List[Integer]`, in the type notation) and tags the value from it where a message
  is built: a List by its elements, each by its own. Reading, a List type's element type is
  checked against each element's tag.
- **A List read off a message by its tag** comes in as the runtime holds a List (js: its cells).
- **A Tuple as a call's only positional arg,** in process, goes bare, tagged by its shape (a
  list): `{ m: 2 }` with `[{ m: "Integer" }]` is one Tuple, where named args are `[{ m: 2 }]`.
- **A typed value's fields** keep their form: a List field in a typed value's wire list is an
  array, read by the field's declared type (its tag is the type's name, which says nothing of the
  field's length).
- **`$extend`'s record is tagged** (`ty: [{ block: …, instance: … }]`), its name Lists by position.
- **The browser host** tags a List it replies by its elements: an address `*`, Text, a number, a
  truth; any other value (a rect) `Anything`.

## Open

- **A List of one Tuple** is ambiguous: `[(1, 2)]` is `re: [1, 2]` with `T` the Tuple's shape
  `["Integer", "Integer"]`, which reads as two elements. Likewise a List type's one-entry `[el]`
  against a List of one names-only Tuple. No test meets it yet.
- **`Anything` as an element's tag** (the browser host's rects): a tag that names no type.
