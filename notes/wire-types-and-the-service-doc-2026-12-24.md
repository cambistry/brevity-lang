# Wire types, and the service doc as a Wire query — 2026-12-24

With the user, 2026-12-24 (a design conversation). Not implemented. Each item says whose it is:
"the user" for a direction or decision of theirs, "proposed" for one worked through and not yet
confirmed.

Bears on, and supersedes where it says so:
- `wire-type-encoding-2026-11-21.md`, "The document": its shape (`public`/`protected` sections,
  `extends`, `$new`, bracketed `re`). Restated below on the tuple model.
- `wire-tagged-forms-2026-11-24.md`: a signature's `args` key, and its bracketed `re`
  (`"re": ["Text"]`), which breaks the collapse rule
  (`wire-op-args-bracketed-re-collapsed-2026-12-11.md`).
- `wire-addresses-lead-with-ampersand-2026-12-10.md`: the `&` lead, if "Addresses carry no
  mark" (below) stands.
- `wire-untagged-scalars-2026-12-09.md`: how tags are placed once scalar slots go untagged.
- `an-actor-is-an-addressed-tuple-2026-12-21.md`, Open: "Destructuring a remote actor: a query on
  the wire, the dynamic form of the class's service doc." This answers it.
- `peers-and-types-2026-12-07.md`, Settled: "compatible means identical, for now". See Open.

## Wire is not JSON (the user)

- **Wire is a protocol of values, not a JSON protocol.** It is built to travel well over JSON,
  YAML, or any minimally descriptive structured-data format, and is not the same thing as any of
  them.
- **Typing is expressed in Wire, not in Brevity.** The JSON type encoding behind the service doc
  and all of the language's typing is kept, but as Wire's own, language-agnostic grammar, which
  JSON carries.

### Follows (proposed)

- **Wire's kinds:** atoms (text, number, boolean, null), bytes, tuples (positional then named),
  tagged forms (a tag and its operands). Because `ty` travels with every value, the value model
  can stay this small. A JSON number is only a number; its lexeme and `ty` say which kind.
- **A type is a Wire value:** an address (a named type) or a tagged form over types.
- **Each encoding maps the kinds its own way.** JSON writes a tagged form as a list headed by a
  `%` string; YAML can write it as a tag (`!or [Integer, null]`); CBOR and EDN have tags of their
  own. The spec is the model plus its JSON mapping, with a second mapping (YAML) to show the model
  isn't tied to JSON.

## Signatures

```json
["%f", { "in": ["Text", { "a": "Integer" }], "re": { "ack": "Text" } }, { "writes": true }]
```

That is `(Text, a: Integer) -> (ack: Text)` overloaded with `() => .`.

- **`in`, not `args`** (the user). A signature describes one exchange. `in` is the type of what is
  sent; `re` (and `ex`, if signatures come to carry errors) are the envelope's reply keys.
  "Arguments" is a language's word for a call.
- **`in` and `re` are shaped as `ty` is,** collapse included: `"re": "Text"`, never
  `"re": ["Text"]`.
- **Absent keys** (the user, for `in`):

  | Key | Absent | Empty |
  |---|---|---|
  | `in` | `in: []`: takes nothing | `in: []` |
  | `re` | silent: no reply envelope | `re: []`: replies an empty tuple |
  | `writes` | `false` | |

  So `() => .` is `{ "writes": true }`, and `() -> ()` is `{ "re": [] }`. `{}` is silent and
  writes nothing, which is illegal, since a silent function writes.
- **`writes` is Wire's, not Brevity's.** `$sub` depends on it. `->`, `=>` and `~>` are Brevity's
  spellings of its values.
- **A function type is its signatures in order,** tried in order: the overload rule of
  `an-actor-is-an-addressed-tuple-2026-12-21.md`.

## The service doc is the actor's type (proposed)

- **An actor's type is its tuple, typed:** named slots for its ops (public bare, protected
  `~`-prefixed), positional signatures for the empty op `$`, and its parents after them as further
  positionals. That is the service document. Lambda types, `ty` tags and the document share one
  grammar.
- **A cell (`*T`)** is shorthand for an actor type answering `$get`, `$set` and `$sub`. It is no
  kind of its own.
- **An actor type with a shape is `%a`:** its address, then its slots. It is both nominal and
  structural. `":"` alone names the type; `["%a", ":", { … }]` also gives its shape.
- **Nothing marks a class.** An actor is a class because its `$` replies an instance of its own
  address (`re` naming `":"`, by "a class's address is its instances' type").

## `$inspect`

```brevity
\ svc.bv \
(title: Text) -> *{
  @go = (x Integer) -> "the number is #{x}"
}
```

```json
{ "id": "1", "op": "$inspect", "to": "svc.bv" }
```

```json
{ "id": "1",
  "re": ["%f", {
    "in": { "title": "Text" },
    "re": ["%a", ":", { "go": ["%f", { "in": "Integer", "re": "Text" }] }]
  }],
  "ty": "%type" }
```

- **The document is a reply** (the user): an actor answers `$inspect` with its type.
- **A `ty` says that `re` holds a type** (the user raised it; `%type` proposed, against the user's
  `%service`). Read under that tag, every string in `re` is an address and every `%`-headed list a
  tagged form. Without it, `["%f", …]` is a list of text.
- **`%` names Wire's reserved types, as `$` names its reserved ops** (proposed). `%` is already
  claimed in address position (`wire-tagged-forms-2026-11-24.md`), so `"%type"` can't clash with
  an application's own names.
- **`%type` over `%service`** (proposed): a service document is a type, and every type the
  grammar writes is a `%type`. `%service` would be the narrower "an actor type", worth having only
  if a receiver should refuse, say, `Integer` as a reply. `$inspect`'s own signature can promise it.
  A type passed as an argument, a `ty` tag forwarded as data and a schema in a cell are all
  `%type` values.
- **`":"` is relative to whoever answers,** and is translated as it leaves, as any address in a
  value is.

### What `use` needs (the user's direction; the shape proposed)

- **A `use` doesn't need the whole interface,** only what it calls. It sends a selection, as
  GraphQL does. The query holds names, and argument types where they choose an overload; the reply
  holds those signatures in full, or an `ex` naming what's missing. The consumer can't send its
  full requirement, because it needs the provider's reply types to type its own code. The compiler
  can work the selection out from the uses of the bound name, so the source doesn't change.
- **Progressive resolution** (the user): a reply type can stay an address (`":"`) for a later
  query instead of carrying its shape. Files that depend on each other settle by narrow queries
  rather than by loading whole interfaces both ways. At compile time, the same envelope goes to a
  built service, not a running one.
- **Hot updates** (the user): a consumer subscribes to its selection (`$sub` on `$inspect`). A swap
  is safe when every live selection is still covered, and the host can check that before the swap.

## Reserved `$` ops replace `cam` (the user)

`cam` (which needed a new name anyway) goes; its forms become ops:

```json
{ "id": "1", "op": "$capture", "to": "Counter:1" }
{ "id": "2", "op": { "$hydrate": { "~count": 5 } }, "to": "Counter:2" }
{ "id": "3", "op": { "$inspect": "div" }, "to": "HTML" }
```

## Addresses carry no mark (the user)

- **`&` goes from the wire; `ty` alone identifies an address.** An address only has to be told
  from text, and its tag does that: an address's `ty` is the type of the actor it addresses (an
  actor's or a class's type, `:T`). This continues retiring `#<…>`.
- **There is no Address type.** An address is a string whose tag is an actor type, as a type
  value is a value whose tag is `%type`.
- The one reason 12-10 gave for a lead character was tag placement under the scalar-tag cull.
  The rule below answers it.
- `fr` and `to` already hold addresses bare, and so do type expressions. Values were the third
  spelling.
- `&` stays in Brevity source as the reference form (`&f`, `&Text`).

### Follows (proposed)

- **Address translation reads `ty`.** Re-rooting an address as it leaves a process, or as a
  `$inspect` reply is passed on, walks the value with its tag. Nothing scans strings.
- **An address loses its look** in logs and docs; `"main:Box:1"` reads as text without its tag.

## Tags are placed per tuple (the user)

```brevity
@fn = (d Document, match Text, after: Text) -> {}
```

```json
{ "op": { "fn": [":my:doc", "potato", { "after": "here" }] }, "ty": ":Document" }
```

- **`ty` is a tuple of tags, collapsed like any tuple.** `":Document"` is `[":Document"]`
  collapsed. The value says how many slots it has.
- **Positional tags cover a prefix** of the value's positional slots, ending at the last one that
  needs a tag. An untagged slot after it is inferred from its value: `"potato"` is Text.
- **Named tags sit under their keys,** only where a slot needs one. `after` is untagged, so Text.
- **Each tuple decides for itself,** nested ones included. A tuple whose slots need no tags has no
  `ty`.
- This changes `docs/Wire.md`'s "`ty` has the same shape as what it labels". A `ty` may now be a
  prefix of its value's positional slots, with only the named slots that need a tag.

## Open

1. **A List in the first slot.** A List collapses to look like a tuple, so a lone List tag over a
   list value reads two ways: `op: { "f": [[1, 2], 3] }`, `ty: ["%t", "List", "Integer"]` is
   either one List or a List then an untagged `3`. Proposed: a lone tag that collapses to a list
   labels the whole value, and a List leading a longer tuple is tagged with the next slot too
   (`ty: [["%t", "List", "Integer"], "Integer"]`). The alternative is to decide by checking types.
2. **The selection's grammar:** a bare name (`"div"`), a list, or a fragment of the document's own
   shape for nested addresses (`{ ":G": { "$": … } }`). Leaning: the fragment, so query and reply
   share a shape.
3. **Tier in `$inspect`:** following 12-21's "tier follows the reader", it shows only what the
   asker can reach; protected names appear only to family.
4. **Compatibility:** covering a selection, against 12-07's "identical, for now".
5. **A version in the reply,** so a subscribed consumer can tell "same shape" from "re-checked and
   still covered".
6. **The instance's address.** `":"` names `svc.bv`'s instances by the class-address rule; the
   11-21 document wrote the instance node `":*"`, which the type encoding also uses for "the
   receiver itself". One of them has to give.
7. **Type parameters on a signature** (`(x T) -> T`, `T` bound per call): whether Brevity has the
   form, and how a signature carries it.
8. **Bytes in each encoding.** JSON needs a mapping, and `blob-wire-form-2026-12-15.md` has one to
   check against the model.
9. **The `test` key.** It is a privileged gate, not an op, and may stay outside `op` while `cam`'s
   forms move in.
10. **`ex` in a signature:** whether signatures carry the type of their error.
