# Wire: a value carries its type in its head; `ty` goes — 2027-01-01

With the user, 2027-01-01. Decided, for this pass: everything Wire does today but chains and the empty op,
which don't exist yet. Takes from `wire-payloads-and-the-literal-head-2026-12-31.md` the parts named
below, and settles them as written here.

Supersedes:
- `wire-op-args-bracketed-re-collapsed-2026-12-11.md` and `wire-op-call-object-2026-12-15.md`: their rules for
  `ty`, which goes. Their collapse stands (a one-slot tuple is its value), and `op` stays the bare name or a
  one-key object.
- `wire-untagged-scalars-2026-12-09.md`: skipping scalar tags in `ty`. There is no `ty`. Its number lexeme
  rule stands, and is what makes scalars need no head.
- `wire-tagged-forms-2026-11-24.md`: the `%` prefix of tagged forms, which becomes `=`.
- `map-and-collection-literals-2026-12-26.md`, "On the wire": a Map's `re` and `ty`.
- `wire-addresses-and-tags-2026-12-27.md`, "Tagging a mixed tuple": a reference's head settles it.

Not in this pass: chains, the empty op (construction stays `{ "$new": … }`), the clause-list service doc
of `=a` and `=def`, reserved-op prefixes (`%` and `$`), literal types and enums.

## The rule (the user)

**Square brackets are a type frame, everywhere.** An array's first element is its head: the type of what
follows. `ty` leaves the envelope; a value carries its type where it stands.

### A tuple of two or more slots is headed `"="`

`"="` means "a tuple follows": its operands are the values, taken literally. At most one object, the named
part, and it comes last, as at present.

```
op: { "nums!": ["=", 1, 2, 3, 4, { "opt": true }] }     (1, 2, 3, 4, opt: true)
op: { "add!": 1 }                                       one arg
op: { "keys!": { "a": 1, "b": 2 } }                     named only: no brackets, no "="
op: "go"                                                no args, as today
re: "string"                                            one slot
re: ["=", 1, 2]                                         (1, 2)
re: { "a": 1, "b": 2 }                                  (a: 1, b: 2)
re: ["=", "positional", { "key": "named" }]             ("positional", key: "named")
re: []                                                  ()
```

- **A one-slot tuple is its value, and must be:** `["=", x]` is malformed. Nothing changes here: it is today's
  collapse.
- **A tuple never nests** (today's rule): a tuple in a slot, a List's element or a name's type is a compile
  error in Brevity, so an object in a tuple is always its named part.
- **An absent `re` is a silent op,** as now.

### Every other array is headed by its type

Built-in and application types alike. The head is a type's name or address (`"List"`, `"Map"`, `":Coords"`,
`"svc:T"`) or a type form (below).

```
op: { "sum": [["List", "Integer"], 1, 2, 3] }            a List[Integer] (below: a head takes its element's type)
op: { "move!": [":Coords", { "x": 1.5e0, "y": 2.5e0 }] }  a term with named fields
re: [":Point", 2, 3]                                      a term with positional fields
re: [":Dot"]                                              a term of no fields
re: [["Map", ["=", "Text", "Integer"]], ["a", 1], ["b", 0]]   a Map[Text, Integer], each entry a pair
re: ["Blob", "aGVs"]                                      a Blob: base64 is a string, not a Text
op: { "$as": ["Type", "Integer"] }                        a Type value
```

- **A container's head may take its element's type,** and its elements then drop their own heads: "A head
  may take its element's type", below. A plain `"List"` head is `["List", "Anything"]`: each element is
  headed by itself, `["List", [":Point", 1, 2], [":Point", 3, 4]]`.
- **A relative head is relative to whoever answers** (12-24): unchanged.
- **The List and the tuple no longer look alike:** `{ "sum": [["List", "Integer"], 1, 2, 3] }` is one arg,
  `{ "sum": ["=", 1, 2, 3] }` three.

### Scalars travel bare

Integer, Decimal and Float by their lexeme (`4`, `4.0`, `4e0`; 12-09), Text, Boolean and `null`. No
change in `op` or `re` for these.

### A receiver is headed `"&"` (the user, 2027-01-02)

Supersedes this note's "A reference is headed by its type" and "a function value is headed by its `=f`".

A value a message can be sent to (an actor, an instance, a function value, a cell) is a **receiver**, and its
head says that and no more: whether a message is valid to send is decided in the front end, so a target needs
to know only that a value is a receiver. Function calls are in principle asynchronous, so a function value is a
receiver as an actor is.

```
["&", ":~g"]                                   a function value
["&", ":"]                                     an actor held by interface, a singleton
["&", ":[k]"]                                  a cell
["&", ":Box"]                                  the class Box, a receiver: what `new` is sent to
[["&", ":Box"], ":Box:1"]                      an instance Box made
[[["&", ":Box"], "Cache:1"], "/service.bv:1:1"]   an instance made by an instance Box made
[["List", ["&", ":Box"]], ":Box:1", ":Box:2"]
```

- **`"&"` is one reserved name,** not a prefix: `"&ns"` and `"&Tool"` are ordinary names, unquoted. `&` is
  Brevity's reference (`&g`), and leaves `*` its source meaning (a cell, an actor's body).
- **An instance's head is its maker, written as the maker's own value.** In a head a receiver reads as "made
  by" (the type encoding's rule: a class's address is its instances' type). It nests: an instance made by an
  instance is headed by that instance's value. An address need not lie under its maker's
  (`/service.bv:1:1` under `Cache:1`): the lineage is in the head, never read off the address. A bare `"&"` is
  a receiver whose maker isn't given.
- **The service document writes a receiver alike** (the user: the wire as consistent with the document as can
  be): an instance of Box is `["&", ":Box"]` in `args`, `re` and a term's definition; `Actor` and an interface
  `"&"`.
- **A maker known only at run time** (a factory made dynamic) is not in this pass: a head's maker is a class of
  the program or a dependency, decided statically.
- **`#<…>` goes** with Text's `\#<` escape, in each runtime's child: every address stands under a receiver
  head, so a bare string is never one (as `to` and `fr` are already bare).
- **Self's class `:*`** in a reply is unchanged here (Open 3).

### A head may take its element's type (the user)

A container's head may be `[Container, ElementType]`: its second position types each element that follows. Each
element is then written as its frame's operands, the head supplied: several in brackets, one bare (as a tuple's
one slot is), a scalar bare as everywhere. `[["List", ["&", ":Box"]], ":Box:1"]` is `["List", [["&", ":Box"], ":Box:1"]]`.

```
term Type(Integer, Integer)

[["List", ":Type"], [1, 2], [3, 4]]              ["List", [":Type", 1, 2], [":Type", 3, 4]]
[["List", "Integer"], 1, 2, 3]
[["List", ["List", "Integer"]], [1, 2], 3]   one operand bare: a List of one
[["List", ":Type"]]                              an empty List of Type
[["List", ["&", ":Box"]], ":Box:1", ":Box:2"]   each a [["&", ":Box"], …]
[["List", ":P"], 2, 3]                           term P(Integer): each a [":P", …]
[["Map", ["=", "Text", "Integer"]], ["a", 1], ["b", 2]]
[["Map", "="], ["a", [":Point", 1, 2]], [1, true]]
```

| Head | Each element is | Written |
|---|---|---|
| `["List", ":Type"]` | a `Type` | `[1, 2]`: `[":Type", 1, 2]` |
| `["List", "Integer"]` | an Integer | `1` |
| `["Map", ["=", "Text", "Integer"]]` | a tuple (Text, Integer) | `["a", 1]` |
| `["Map", "="]` | a tuple of any slots | `["a", [":Point", 1, 2]]` |
| `["Map", ":Pair"]` | a `Pair` | `[1, 2]`: `[":Pair", 1, 2]` |

- **The type types the grouping as well as the slots** (the user): a Map's entry type is a tuple's slots' types,
  `["=", "Text", "Integer"]`, not its key's and value's beside each other. A bare `"="` says "a tuple", its slots'
  types not given: `["Map", "="]` is `Map[Anything?, Anything?]`, the vernacular map of anything, not one to
  encourage. A Map's entry type is a fourth place a tuple's slots' types stand, beside `args`, `re` and a term's
  definition.
- **The head is the declared type** (the user): the container's type as the program declares it, decided
  statically, not the narrowest type its values happen to share. A `List[Anything]` holding only Integers is
  `[["List", "Anything"], 1, 2]`.
- **A tuple's slots' types supply each slot's head:** under `["Map", ["=", "Text", ":Point"]]` an entry is
  `["a", [1, 2]]`, its second slot `[":Point", 1, 2]`. Deeper levels, as they come.
- **Narrowing:** where a slot's or an element's type isn't one type (`Anything`, a union, an optional), its value
  keeps its own head: `[["List", "Anything"], 1, [":Point", 1, 2], false, [["&", ":Box"], ":Box:1"]]`. In the Map
  above, `["a", [":Point", 1, 2]]` is narrowed in its value slot.
- **A Map takes one parameter, its entry type:** any type of two positional slots, a tuple's or a term's.
  `term Pair(Anything, Anything?)` makes `Map[Pair]`, `[["Map", ":Pair"], [1, 2]]`. An entry read from it is a
  `Pair`, and the Map behaves as any Map. A term with a named field is no entry type. `Map[Text, Integer]` is
  shorthand for `Map[(Text, Integer)]`. `Map[Pair]` in Brevity's source is not in this pass.
- **The Map's key types** (Text and Integer, `map-and-collection-literals-2026-12-26.md`, "Keys") are a constraint
  of the implementation so far, not of the wire: an entry type's first slot isn't held to them here.

### Where a type is read

An array is read as a type only where a type stands; elsewhere it is a value. `["List", "Integer"]` is a List of
one Text as a value, and `List[Integer]` as a type.

- **At a head,** and everything inside one (a generic's parameter, an `=f`'s profile).
- **In a service document,** all of it (12-24: the document is a type).
- **Under a `Type` head:** a type as data is a value of type `Type`, `{ "$as": ["Type", ["List", "Integer"]] }`; a
  document served as a value is `["Type", { … }]` (12-24's `%type`).

A value's head is the type it has, never a union, so a `=` form other than `"="` never leads a value's frame.

### A slot takes its type's subtypes (the user)

A value matches a slot of its type or a supertype: Integer < Decimal and Integer < Float, the core types' only
cases. `4` fills a Decimal slot and a Float slot, under a head or not; a Decimal or Float lexeme doesn't fill an
Integer slot.

## Type forms take `=` for `%` (the user)

`%or`, `%opt`, `%f`, `%many` become `=or`, `=opt`, `=f`, `=many`, in messages and the service document alike.
`%t` goes: a generic type is written as its head is, its name then its parameter (above), so `List[Integer]` is
`["List", "Integer"]` and `Map[Text, Integer]` is `["Map", ["=", "Text", "Integer"]]`, in documents, `args`, `re` and
heads alike. An array in a type's position headed by a type's name is that type with its parameter.
An address segment led by `=` is quoted.

**A tuple isn't a type** (the user). Types strung together in a tuple mint no type: a term does. So
`["=", "Integer", "Text", { "k": "Integer" }]` and `{ "k": "Integer" }` are not types. They are **the types of a
tuple's slots**, and mean something only where a tuple is expected: a function's `args` and `re`, and a
term's definition. There they are written as a tuple value is: `"="` heads two or more, the named part last,
one slot collapses, none is `[]`.

| Tuple | Value | Its slots' types |
|---|---|---|
| `(1, "a", k: 2)` | `["=", 1, "a", { "k": 2 }]` | `["=", "Integer", "Text", { "k": "Integer" }]` |
| `(1)` | `1` | `"Integer"` |
| `(k: 1)` | `{ "k": 1 }` | `{ "k": "Integer" }` |
| `()` | `[]` | `[]` |

```
["=f", { "args": ["=", "Integer", ["=opt", "Text"], { "k": "Integer" }], "re": "Integer", "writes": false }]
["=f", { "args": "Integer", "re": ["=", "Integer", "Text"], "writes": false }]
["=f", { "args": [], "re": [], "writes": true }]
```

`re: ["Integer"]` is `re: "Integer"`. A tuple of slots' types is never a head: only a type is, and a tuple
value's head is `"="` alone.

### The service document writes each op as its `=f` (the user)

An op's clauses are its function type: one `=f` form, its profiles as operands, in order, tried in order
(the overload rule). The document and a function value's head share the form.

```
"public": { "$new": ["=f", { "args": "Integer", "re": ":C", "writes": false }],
            "go": ["=f", { "args": "Text", "re": "Text", "writes": false }, { "re": [], "writes": true }] }
```

A term's definition is its slots' types, as a tuple: `":Widget": ["=", "Text", "Text"]`, `":P": "Integer"`.

## Later: the empty op and chains (the user)

Not in this pass; recorded for the one that takes them. At the top of `op`:

| `op` | Meaning |
|---|---|
| `""` | the empty op, no args: its name is the empty one, as `"go"` is op `go` with none |
| `["=", …args]` | the empty op with args: the "type" of a raw actor payload |
| `["=ops", …steps]` | a chain, each step by this same rule (leaning) |

```
op: ["=ops", "", { "inc!": 5 }, ["=", 1, 2]]
```

- **A chain is headed `"=ops"`** (the user; leaning): every array at the top of `op` is then headed, as
  everywhere, with no exception for a chain. An array there headed by anything else is malformed. A
  chain may start with any step, `""` and `["=", …]` included; a one-step chain is redundant, and legal.
- **Set aside: a headless chain,** `["", "val", ["=", 1, 2]]`, any array not led by `"="`. It parses, but only
  by a rule of its own, that a chain never leads with `"="` (`["=", "", { "inc!": 5 }, …]` is the empty op with
  three args), and its first element is a step, where everywhere else it's a head.
- **A step keeps a one-slot payload's brackets** (`["=", x]`), as the top of `op` does: a bare string or
  one-key object there is an op, so the collapse of value position doesn't reach it.
- Against `wire-payloads-and-the-literal-head-2026-12-31.md`: `""` takes the place of its `[]` as the empty
  op with no args, and `"=ops"` heads what it left headless.

## Open

1. **A literal type.** In `wire-payloads-and-the-literal-head-2026-12-31.md`, `["=", "done"]` was the type
   whose one value is `"done"`, and the light enum `["=or", ["=", "done"], ["=", "closed"]]`. Under this
   note that is a one-slot tuple, malformed; a literal type is a type, and needs a form of its own.
2. **`[]` at the top of `op`** once `""` is the empty op with no args: the same call, or malformed.
3. **Self's class `:*`,** a reply that is the receiver itself: `:*` as it stands, or `["&", ":*"]` with the
   receivers.
