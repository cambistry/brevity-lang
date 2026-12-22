# Plover: an op's args are bracketed, a reply collapses — 2026-12-11

The user, 2026-12-11. Supersedes, in `plover-one-slot-tuple-2026-12-09.md`, the `op` rows of the
rule ("one positional: the value" for an op's args, `op: [123, "$set"]`) and its Open item on
chains; in `plover-list-tags-2026-12-10.md`, "An op's `ty` is a tuple too" and the `op` rows of its
table. Restores, for `op`, the table in `op-args-always-bracketed-2026-11-15.md`. The reply rules
of both notes stand.

## Why

With chains (`plover-op-chains-2026-11-15.md`, obligatory for every actor), a collapsed lone arg
makes `op` unreadable without the target's interface:

```
actor {
  x *Text? = null
  @wow! = (y Text) -> { x <- y }
  @store! = (z Text? = null) -> { x <- z }
}

op: ["wow!", "store!"]     \ store!("wow!"), or wow!() then store!()?
```

`ty` can't settle it: collapsed, `["Text", "Integer"]` is one step of two args or two steps of
one. Bracketing only the ambiguous case (a lone arg whose wire form is a string or an object) was
rejected: the writer would test each value's wire form, not its type (a List of one Text travels
as a string), and the reader would refuse both spellings.

## The rule

- **In `op`, the element before a name is its arg tuple, always an array:** its positionals, then
  its named part as a trailing object. An arg-less step is the bare name. So each `op` element's
  JSON type says what it is: a string a name, an array args, an object a subop.
- **A reply collapses.** A reply is expected to be one value; a reply tuple is the unusual case,
  and it reads as one.
- **Values inside either collapse as before:** a List of one travels as its element, a List's tag
  is its elements' types by position.
- **`ty` collapses everywhere,** `op` included: it describes slots, and names no op, so `[T]`
  reduces to `T` at every level. It keeps its structure: a chain's `ty` holds one entry per arg
  tuple, each reduced, counted off `op`; a chain of one arg tuple has that tuple's alone.

| Tuple | `op` args | `re` |
|---|---|---|
| nothing | no arg element | `[]` |
| one positional | `[a]` | `a` |
| two or more positionals | `[a, b]` | `[a, b]` |
| positionals and names | `[a, { k: v }]` | `[a, { k: v }]` |
| names only | `[{ k: v }]` | `{ k: v }` |

```
f(5)              op: [[5], "f"]            ty: "Integer"
f(1, 2)           op: [[1, 2], "f"]         ty: ["Integer", "Integer"]
f(k: 1)           op: [[{ k: 1 }], "f"]     ty: { k: "Integer" }
f([7])            op: [[7], "f"]            ty: ["%t", "List", "Integer"]
store!("wow!")    op: [["wow!"], "store!"]  ty: "Text"
return 5          re: 5                     ty: "Integer"
return [5]        re: 5                     ty: ["%t", "List", "Integer"]
return a: 1, b: 2 re: { a: 1, b: 2 }        ty: { a: "Integer", b: "Integer" }
return signal     re: { dismiss, code }     ty: ":Signal"
```

- **A bracketed one-slot reply** (`re: [5], ty: ["Integer"]`) stays refused as malformed, and an
  op's lone arg without its bracket is read as what its JSON type says (a string a step name).
- **A reply that is an object is a tuple of names,** its `ty` the names' tags, or a value of a
  declared type whose fields are all named, its `ty` the type's: no brackets in `re`.
- **A names-only declared type's value as an arg** is its object inside the arg tuple:
  `f(signal)` is `op: [[{ dismiss, code }], "f"], ty: ":Signal"`, told from `f(dismiss:, code:)`
  by its tag. The browser host's `HTML:Event` arg takes its bracket the same way.
- **`$as`'s type is its arg,** bracketed and tagged: `op: [["Integer"], "$as"], ty: "Type"`. It
  travelled untagged, written as a step name. `"Type"`, the umbrella for value and actor types
  (`value-types-2026-12-08.md`), is the default taken in building it; the user may name another.
- **An arg-less step is its bare name.** `[[], "$new"]` reduces to `["$new"]`, to `"$new"`; the
  long forms are refused.
- **A List's elements are values, never tuples.** A tuple is a form, not a type, so no List is
  typed to one: `[(1, 2)]` is a compile error. This settles the List-of-one-Tuple item in
  `plover-list-tags-2026-12-10.md`.
