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
op: { "sum": ["List", 1, 2, 3] }                          a List[Integer]
op: { "move!": [":Coords", { "x": 1.5e0, "y": 2.5e0 }] }  a term with named fields
re: [":Point", 2, 3]                                      a term with positional fields
re: [":Dot"]                                              a term of no fields
re: ["Map", ["=", "a", 1], ["=", "b", 0]]                 a Map, each entry a pair
re: ["Blob", "aGVs"]                                      a Blob: base64 is a string, not a Text
op: { "$as": ["Type", "Integer"] }                        a Type value
```

- **Wire says what is travelling, not what could:** no generics in a value. A List of Points is
  `["List", [":Point", 1, 2], [":Point", 3, 4]]`; an empty List is `["List"]`.
- **A relative head is relative to whoever answers** (12-24): unchanged.
- **The List and the tuple no longer look alike:** `{ "sum": ["List", 1, 2, 3] }` is one arg,
  `{ "sum": ["=", 1, 2, 3] }` three.

### Scalars travel bare

Integer, Decimal and Float by their lexeme (`4`, `4.0`, `4e0`; 12-09), Text, Boolean and `null`. No
change in `op` or `re` for these.

### A reference is headed by its type

**An address is a value, not a type** (the user): `#<…>` says where, never what. A reference is headed by
its type like any other value, even where the address names a class:

```
re: [":~Box", "#<:~Box:1>"]     an instance of Box
re: ["File", "#<File:1>"]       a File
re: ["*Text", "#<:[k]>"]        a cell of Text
re: ["*", "#<:>"]               an actor
```

### A head may be a type form; a function value is headed by its `=f`

**A head is a type, and a type may be a form** (the user). A function value is headed by its profile:

```
re: [["=f", { "args": "Integer", "re": "Integer", "writes": false }], "#<:~g>"]
```

The receiver reads the value by its head, as it reads `ty` today.

## Type forms take `=` for `%` (the user)

`%t`, `%or`, `%opt`, `%f` become `=t`, `=or`, `=opt`, `=f`, in messages and the service document alike.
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
