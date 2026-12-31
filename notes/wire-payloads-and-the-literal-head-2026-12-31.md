# Wire: a message is a payload; every array is headed — 2026-12-30/31

With the user, 2026-12-30 and 31 (a design conversation). Not implemented. Each item says whose it
is: "the user" for a direction or decision of theirs, "proposed" for one worked through and not
confirmed, "speculative" for an idea raised and left.

The governing direction (the user): **Wire comes first, and Brevity is built to do what Wire
needs.** Wire sends a payload to an address; it doesn't know from ops. Making sense of a payload
is the receiving language's job.

Bears on, and if taken supersedes where it says so:
- `wire-op-call-object-2026-12-15.md`: `op` as the bare name or a one-key object stands; its
  refusals (`bad_op` for an array, `op_keys`, `op_no_args`, `op_one_bracketed`) and `ty` describing
  the arg tuple go.
- `wire-call-objects-and-tap-2026-12-15.md`: the chain as `["$new", { … }, "total"]`, `$tap`'s arg
  as a message (`{ op, to, id }`), "`$` leads reserved methods".
- `wire-op-args-bracketed-re-collapsed-2026-12-11.md`: its rules for `re` and `ty`. The collapse
  stands in value position; `ty` goes.
- `wire-untagged-scalars-2026-12-09.md`: skipping scalar tags in `ty`, and its open item on the
  mark for a skipped slot. There is no `ty` to skip in. The number lexeme rule stands.
- `wire-tagged-forms-2026-11-24.md`: `%` as the head of tagged forms, and `%t`, `%or`, `%opt`,
  `%f`, `%iface`. The prefix becomes `=`.
- `wire-types-and-the-service-doc-2026-12-24.md`: signatures as `["%f", { in, re }]` under op keys;
  `%a` with named slots; `%type`; "`%` names Wire's reserved types, as `$` names its reserved ops";
  the `$` ops replacing `cam`.
- `an-actor-is-an-addressed-tuple-2026-12-21.md`, `every-call-is-a-message-2026-12-24.md` decision
  3: construction is the empty op, and `$new` is deprecated (the user).
- `enums-2026-12-15.md`, Open: the wire tag of a case.

## The problem

The empty op had no spelling but a symbolic key: `{ "$new": [args] }`, `{ "": [args] }`,
`{ "$": … }`. The user wanted construction's args to be the whole entry. That led to the actor
receiving payloads, and from there to where tuples, ops, chains and types sit on the wire.

## An actor receives payloads (the user)

- **An op is part of the payload.** `do: (Integer) -> { … }` is, from Wire's side, a clause taking
  the payload `{ do: 123 }`. An actor's interface is one ordered list of clauses, named and
  positional alike.
- **Order is the overload rule** (12-21), now across named ops too: an override is an earlier
  clause matching the same payload; a clause an earlier one covers is unreachable.
- **Other languages.** Erlang, Elixir and Akka Typed already work this way: a message is a term,
  `{do, 123}` a tagged tuple, the "op" its first atom. A method language (Java, JS, Ruby, Orleans)
  maps a one-key payload to a method and needs a name for the empty op: the un-namespaced call to
  the actor itself is mostly Brevity's (and Python's `__call__`). The model costs either family
  nothing.

### First version, and the collisions it met

- **A named arg to the empty op was the op.** `C(do: 123)` and `C.do(123)` were both `{ do: 123 }`,
  so `(do: Integer) -> *{ … }` and `@do = (Integer) -> …` were one profile. The user counted it a
  loss of expressivity in Brevity. The headed tuple (below) separates them again:
  `["=", { "do": 123 }]` against `{ "do": 123 }`. Proposed: a gain, since the identification was
  only ever a way around `{ "": args }`. The user undecided.
- **A no-arg op against a lone Text.** If `"inc!"` is `{ "inc!": [] }` collapsed, `C("input")` is
  `"input"` and reads as a call of `@input`. Weighed and set aside: tagging the Text
  (`in: "input", ty: "Text"`: longer than `: []`, and subject to tuple collapse on the `ty` side);
  a bracketed lone Text (`["input"]`: a one-slot tuple, illegal Wire); telling them by the
  receiver's clauses (a `(t Text)` clause takes every string, so it would overlap every no-arg op).
  The user then took `{ "go": [] }` as a no-arg op: a key, not a payload.
- **A chain against a tuple.** `[[], { "inc!": [] }]` is both a two-step chain and the tuple
  `((), inc!: ())`. Moving the chain to a key of its own (`then:`) only moves the question: a
  one-step chain is a one-slot array, and a collapsed one is a tuple again.

### Ways through, set aside

- **The op in the address** (`to: "actor:go", in: 5`; a function value is its rooted address). The
  user: it undermines the model, in which the op is part of the payload.
- **`then:` holding one-key objects only,** a positional step taking the escape hatch
  (`{ "$new": … }`) mid-chain; **a linked chain** (`then: { in, then: { … } }`), regular but nested
  a level per step.
- **`in` for one step and `ch` for a chain of two or more** (the user), then **each step as
  `{ in, ty }`** (the user), its tags grouped with it. Sound, and `ch` never one-slot. Overtaken by
  inline typing: with no `ty`, a step needs no wrapper.
- **`[]` or `"%"` as "nothing to tag" in a `ty` entry.** Overtaken likewise.

## Every array is headed by its type (the user)

`ty` leaves the envelope. A value carries its type where it stands: an array's first element is its
type, an address (`":Point"`, or absolute) or a reserved head.

- **A plain tuple has the literal head `"="`:** `["=", 1, 2]`. `[]` alone is the empty tuple.
- **A typed value is headed by its type:** `[":Point", 1, 2]`, `[":Custom", 2.5]`. Erlang's record
  convention, `{point, 1, 2}`; the Erlang target maps a Wire array to a tuple, dropping `"="`.
- **An object is always a named part;** a typed record with names is `[":Point", { "x": 1 }]`.
- **Scalars travel bare,** their kind read from the lexeme (12-09).
- **Wire documents what is travelling, not what could** (the user): no generics in a message. A
  List of Points is `["List", [":Point", 1, 2], [":Point", 3, 4]]`, each element saying so.
- **No escaping:** the head is always a type, so a Text in the first slot is just a value
  (`["=", "x", 2]`).
- **Raw processing loses nothing** (the user): `["=", "x"]` imports into Brevity literally, as a
  two-slot tuple. That freed the one-slot rule, which had been the limiting constraint.

Costs, stated: `"=",` on every tuple of two or more, and a homogeneous list repeating its element's
type. A reader that wants only values strips heads. Inline tags carry over natively to YAML tags,
CBOR tags, EDN's `#tag` and Ion annotations (12-24: each encoding maps the kinds its own way); a
parallel `ty` tree has no counterpart in any of them, and forwarding a value keeps its type with no
`ty` sub-tree to slice.

### Value position collapses (the user)

**In value position a one-slot tuple is its value, and must be:** `["=", x]` is malformed. Value
position is everywhere but the top of `op`: `re`, an op's args under its key, anything nested.

| Value | Wire |
|---|---|
| `(1)` | `1` |
| `(1, 2)` | `["=", 1, 2]` |
| `(k: 1)` | `{ "k": 1 }` |
| `(Point(1, 2))` | `[":Point", 1, 2]` |
| `((1, 2))` | `["=", 1, 2]`, as `((1, 2))` is `(1, 2)` in Brevity |
| `()` | `[]` |

So `{ "go": 123 }`, `{ "go": "x" }`, `{ "go": ["=", 1, 2] }`, `{ "f": [":Point", 1, 2] }` and
`re: 5`.

## `op` (the user)

`op` is typed by its key, so its top takes no head of its own. Read by JSON type:

| `op` | Meaning |
|---|---|
| `"go"` | op `go`, no args: the shorthand for `{ "go": [] }` |
| `{ "go": 123 }` | op `go` with args |
| `["=", "constructor", "args"]` | the empty op with args; brackets kept for one value too |
| `["=", "go"]` | the empty op with the Text `"go"` |
| `["=", { "do": 123 }]` | the empty op with a named arg |
| `["=", [":Point", 1, 2]]` | the empty op with one typed value |
| `[]` | the empty op, no args |
| any other array | a chain |

- **The top of `op` is the one place a one-slot tuple keeps its brackets,** since a bare string or a
  one-key object there is an op.
- **An `op` array headed by `"="` is a payload; any other is a chain** (proposed, from the user's
  form). `"="` is no op name. A chain has two steps or more (one is written as the step); an empty
  chain means nothing, so `[]` is the empty op.
- **Each step of a chain takes the `op` rule:**

  ```json
  { "to": "actor", "op": [[], "inc!", { "add!": 1 }, "val"] }
  { "to": "C", "op": [["=", 5], { "append!": "addition" }, "val"] }
  { "to": "C", "op": [["=", "constructor", "args"], "inc!"] }
  ```

  A positional step is a headed array, so a chain never starts with `"="`.
- **`tap`** (the user's form `[{in: []}, {tap: {"inc!": []}}]`, before inline typing): a step whose
  result is dropped, its arg a step or a chain, perhaps with a relative `to`. Proposed: a reserved
  op, `{ "%tap": "inc!" }`, `{ "%tap": { "to": ":kid", "op": [ … ] } }`.

## The head: `"="` (the user)

Weighed for the plain tuple's head, on the user's two criteria: unnoisy, and never wanted as a type
name (a constraint on the lead character of any namespace).

| Head | Against |
|---|---|
| `"%"` | loud for "ignore me"; `%` already leads reserved types |
| `"_"` | reads as a missing or ignored value |
| `null` | reads as missing; `[null, null, 2]` reads only by counting; the Null type in the doc |
| `""` | looks like an address, which a translator would rewrite as it leaves a child; 12-24 considers `""` as self |
| `"()"` | precise, and two characters |
| `";"` | quiet; faint sense of sequencing (a chain's job) and, in Erlang, of alternatives |
| `"="` | taken |

**`=` says that the operands are values, taken literally.** In a value, `["=", 1, 2]` is the tuple
of those values. In a type, `["=", "done"]` is the type whose one value is `"done"`: a value read
as a type is its own literal type. One meaning, both places. YAML 1.1 resolves a plain `=` to its
value type; 1.2 dropped the rule.

### `=` leads the type system (the user)

The reserved type forms take `=` for `%`: `"=or"`, `"=t"`, `"=f"`, `"=a"`, `"=def"`, `"=type"`.
The bare `=` is the family's nameless member, "no constructor: just these". `=Library:Custom` is
far less likely as a namespace than `%Library:Custom`, and `%` leads percent-encoding in paths and
URLs (`%20`), which already needed 11-24's quoting rule. An address segment led by `=` is quoted.

- **The doc's tuple of types needs a name in the family:** `["=", "Integer", "Text"]` is now the
  literal pair of strings. `["=tuple", "Integer", "Text"]`, or shorter. Open.
- **The light enum comes free** (enums-2026-12-15, option 1): `["=or", ["=", "done"], ["=", "closed"]]`.

## The service doc (proposed)

An interface can't presuppose an op key, so it is a tuple of clauses (the user), each clause keyed
(the user's alternative, preferred over a positional `[in, re, opts]`: records read in any language,
absent keys keep 12-24's meanings, and it grows by keys):

```json
["=a",
  ["=def", { "Point": { "x": "Integer", "y": "Integer" }, "Id": "Integer", "Dot": [] }],
  { "in": [], "re": ["=a",
    { "in": { "go": "Integer" }, "re": "Text" },
    { "in": { "inc!": [] }, "re": ":", "writes": true },
    { "in": { "shh.": [] }, "writes": true },
    { "in": { "move": ":Point" }, "re": ":Point" }
  ] },
  { "in": { "class_fn": [] }, "re": "Text" }
]
```

- **An operand of `=a` is told by its JSON type:** an object a clause, a string a parent (its
  clauses follow, as 12-24's parents after the positionals), an array a tagged form (`=def`).
- **Clauses in order are the overloads;** a selection (`use`) is a pattern, the clauses whose `in`
  matches `{ go: … }`, answered in order. An index by op name is one pass.
- **The doc doesn't take the message's collapses.** In type position a string is a type's address,
  so a no-arg op is `{ "inc!": [] }`, never `"inc!"`, and `[]` is the empty-tuple type. Messages are
  written by the million and are economical; the doc is read by tools and is regular.
- **An absent `re` is silent,** and `writes` absent is false (12-24's table). `null` stays the
  Null type.
- **`":"` is the nearest enclosing `=a`:** in the instance's interface, the instance. Whether an
  `=a` names its address (`["=a", ":", …]`), making a constructor's reply nominal, is open.
- **Terms are `=def`, a map of name to shape,** shaped as values are (`term Id(Integer)` is
  `"Integer"`, a term of no fields `[]`). Everything in it is a term, nominal: `"Id": "Integer"` is
  no alias. A union of terms nests its cases as definitions, which gives the cases addresses
  (`":Shape:Circle"`):

  ```json
  "Shape": ["=or", { "Circle": { "r": "Float" }, "Rect": { "w": "Float", "h": "Float" }, "Dot": [] }]
  ```

  A selection's reply includes only the terms its clauses name; a reference can stay `":Point"`,
  and `%inspect` sent to `:Point` answers its shape (12-24's progressive resolution).

## Reserved ops: `%` for Wire's, `$` for Brevity's (the user's leaning)

`$` ops are mostly Brevity's: `$set` and `$update` are spelled so to let an actor have its own
`@set` and `@update`. Verbs about relationships between actors are a real or informal Wire
standard, and `%`, freed from types, is the less intrusive prefix for them.

- **`%` is an identifier character in almost no language** (JS, Python, Java, Rust, Go; Erlang only
  quoted), where `$` is legal in JS, Java and PHP. A `%` op can't collide with any language's own
  method; every binding maps it on purpose.
- **Sorted, proposed:**

  | Op | Whose |
  |---|---|
  | `%sub`, `%unsub`, `%extend`, `%inspect`, `%tap` | Wire |
  | `%capture`, `%hydrate` | Wire, probably: a host of any language sends them |
  | `$new` | deprecated: the empty op |
  | `$get`, `$set`, `$update` | Wire if a cell is (12-24: `*T` answers them), then `%` |
  | `$as` | Wire if peers coerce, Brevity's if only its runtime does |

- **If no op is left that only a Brevity runtime sends, `$` goes,** and `%` alone protects
  Brevity's `@set` as `$` did.
- **An op is also an address segment** (`actor:go`), where `%` leads a percent-escape (`%ad…`), so
  a `%`-led segment stays quoted.

## Open

1. Whether the named-arg split (`["=", { "do": 123 }]` against `{ "do": 123 }`) is a gain.
2. The doc's tuple-of-types head (`=tuple`, or shorter).
3. Which ops only a Brevity runtime sends; whether `$` survives.
4. `%tap`'s arg: a step, a chain, a relative `to`, an `id` routing its reply.
5. A chain's error reply naming the step (by index).
6. A nominal constructor reply: `=a` carrying its address.
7. Generic terms (`term Box(T)`) in `=def`.
8. Errors: `ex` keyed by op name has no key for the empty op.
9. The size of a homogeneous list, each element headed.
10. Speculative: folding the op into the head (Akka's case-class-as-op, `["go", 5]`). Set aside: it
    mixes local op names with type addresses (`["Integer", 5]`, a value or an op named `Integer`).
