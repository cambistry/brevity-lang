---
created: 2027-01-01
---
# Type forms should take the `=` prefix, and a tuple of slots' types be headed `"="`

Child of `wire-values-carry-their-types-in-their-heads`; first.

Today: a type form leads with `%`, and the slots' types of a function's args and reply are a bare array,
one slot bracketed: `['%f', { args: ['Integer', ['%opt', 'Text'], { k: 'Integer' }], re: ['Integer'], writes: false }]`
(src/type_enc.js, src/fn_forms.js, src/codegen/fn_signature.js, src/codegen/ty_tags.js, the service document's
`sigTy`, src/service_shape.js).

Expect (`notes/wire-values-carry-their-heads-2027-01-01.md`, "Type forms take `=` for `%`"): `=t`, `=or`, `=opt`, `=f`; a tuple of slots' types
written as a tuple value is, `"="` heading two or more, the named part last, one collapsing, none `[]`:
`["=f", { args: ["=", "Integer", ["=opt", "Text"], { k: "Integer" }], re: "Integer", writes: false }]`. A rest's
run (`%many`) takes `=many`. Front tests of the forms: a function's type, a term's definition, the document.

Decide first (the note's Open 2, the user's): the service document's overload list
(`$new: [{ args, re, writes }, …]`, an op's clauses), under "brackets are a type frame".


## Decisions

- **The document writes each op as its `=f`** (the user, 2027-01-01; the note's "The service document writes
  each op as its `=f`"): one form, its profiles as operands, in order. `$new: ["=f", { args: "Integer", re: ":C",
  writes: false }]`, `go: ["=f", { … }, { … }]`. Clause `args`/`re` collapse; a term's definition is its slots'
  types as a tuple (`":Widget": ["=", "Text", "Text"]`, `":P": "Integer"`).

## Done

Commit on `t/wire-values-carry-their-types-in-their-heads`: "Type forms take `=`; a function's profile and a term's definition are tuple forms".

- `%t`, `%or`, `%opt`, `%f`, `%many` to `=…` in the front end and every runtime (js, erlang, rust), the
  wire host services (`wire/*.mjs`) and the board's (`kanban/bv/system/*.mjs`).
- src/type_enc.js: a profile's `args` and `re` are stored in the tuple form (`"="` heading two or more, one slot
  its type alone, none `[]`; a reply's union of shapes each so written). `fnOf` writes it; `fnSignature(s)`
  reads it back as entry lists, so the ~70 passes that read a profile are unchanged.
- The tuple form writes `(A | B)` and `(A) | (B)` alike. Read back, a union of lone types is one slot of
  that union; one with a tuple (several slots, none, a named part) or self among its members is a union of
  shapes. So `(Integer | ())` now shows as `(Integer) | ()`, the same type (one test's text changed).
- src/service_doc.js: each op is its `=f` form, an overload its profiles in order; a cell's `$get`/`$set`,
  `$as`, `$new` likewise; a term's definition a tuple form. The reader takes each op by its `=f` and refuses
  any other form ("The op 'f' of a service document is its function type, an '=f' form").
- An address token led by `=` is quoted (src/codegen/wire_tokens.js, rust `bv_addr_quote`, erlang `bv_addr_quote_`).
- scripts/wire_type_forms.mjs (kept): rewrote the tests' and the host documents' literal forms; JSON text in
  test strings and `types` asserted whole were done by hand.
- Tests: `__tests__/front/types/type_forms.front.test.js` (a function's type, the document's ops and terms, a
  document read back, a bare list refused); `cam/wire_tokens.test.js` (`=` quoted).

### Probed

Programs and messages in `$CLAUDE_JOB_DIR`; `main` sends `%` forms, the branch `=` forms.

```brevity
g = (a Integer, b Text) -> a
h = (a Integer) -> a
h << (a Text, b Text) -> 0
apply = (f (Integer) -> (Integer)) -> { return ...f(5) }
@fv = () -> &g
@lam = () -> (n Integer) -> n + 1
@over = () -> &h
@local = () -> { return ...apply((n Integer) -> n * 2) }
@call = (f (Integer) -> (Integer)) -> { return ...f(3) }
@pair = (f (Integer, k: Text) -> (Integer, Text)) -> { return ...f(1, k: "a") }
```

| Shape | main (js, erlang, rust) | branch (js, erlang, rust) |
|---|---|---|
| a function value replied (`&g`) | `ty: ["%f",{"args":["Integer","Text"],"re":["Integer"],…}]` | `ty: ["=f",{"args":["=","Integer","Text"],"re":"Integer",…}]` |
| a lambda replied | `["%f",{"args":["Integer"],"re":["Integer"],…}]` | `["=f",{"args":"Integer","re":"Integer",…}]` |
| an overload's value (`&h`) | both profiles, `%f` | both profiles, `=f`, in order |
| a lambda passed locally | `re: 10` | `re: 10` |
| a function arg in, called back (`call`) | `→ op: {"~k":3}` out to `c:~k` | same |
| a mixed-args function in (`pair`) | `→ op: {"~p":[1,{"k":"a"}]}` | same |
| a function arg tagged in the other form | `ex: bad_op` | `ex: bad_op` |
| a List replied, a List arg in | `%t` tags, `re: 2` | `=t` tags, `re: 2` |
| a Map cell replied | `["%t","Map",…]` | `["=t","Map",…]` |
| a `Text?` reply, optional params in | same replies | same replies |

Front, compiled (tests): a function's type, overloaded ops in the document, term definitions, a document
read back, a bare clause list refused.

Not probed: an address token led by `=` at runtime (no Brevity form makes one; unit-tested on js), the browser
and dom targets (the suite runs them).

Found, a gap `main` has too, filed as `fix-a-remote-overload-s-call-is-typed-by-every-profile-s-reply` (Exterminate): a call of a remote overloaded op types its reply as the union
of all its profiles' replies, not the matched profile's (`S.f(1)` with a `(Text, Text) -> (Text, Integer)`
profile beside it is refused as several values).

## Sent back from review (2027-01-01)

The note moved after readying (notes/wire-values-carry-their-heads-2027-01-01.md, "A head may take its element's
type" and "Type forms take `=` for `%`"): `%t` goes, not to `=t`. A generic type is written as its head is, its name
then its one parameter; a Map's parameter is its entry type, a tuple's slots' types.

| Type | Branch (8982f6a07) | Expect |
|---|---|---|
| `List[Integer]` | `["=t", "List", ["Integer"]]` | `["List", "Integer"]` |
| `List[Point]` | `["=t", "List", [":Point"]]` | `["List", ":Point"]` |
| `Map[Text, Integer]` | `["=t", "Map", ["Text", "Integer"]]` | `["Map", ["=", "Text", "Integer"]]` |
| a bare `*Map` | `["=t", "Map", []]` | `["Map", "="]` |

Steps before readying again:
1. src/type_enc.js `genericOf`/`isGeneric`/`genericParams` and the `=t` tag go to the `[name, param]` form, a Map's
   param its entry's tuple form; `mapKey`/`mapValue` read it. An array in a type's position headed by a type's
   name (not a `=` form) is a generic.
2. Each runtime's reading of a List's and a Map's tag (`bv_is_list_tag`, `_bv_is_list_tag`, `bv_is_map_tag`, the
   element and entry tags) follows. `ty` still carries each element's tag by position until the runtime
   children: only the generic's spelling changes here.
3. The tests and host documents: the script's `=t` rewrite redone as `[name, param]`.
4. Its commit amended (a fixup), the probes of Lists and Maps rerun, the Probed table updated.


## Answered (2027-01-01)

Fixed in the child's one commit, amended. A document and a function type write a generic in the note's grammar:

| Source | Written |
|---|---|
| `List[Integer]` | `["List", "Integer"]` |
| `List[List[Integer]]` | `["List", ["List", "Integer"]]` |
| `List[(Integer, Text)]` | `["List", ["=", "Integer", "Text"]]` |
| `Map[Text, Integer]` | `["Map", ["=", "Text", "Integer"]]` |
| `Map[Integer, List[Pt]]` | `["Map", ["=", "Integer", ["List", ":Pt"]]]` |
| `List[Integer]?` | `["=opt", ["=or", ["List", "Integer"], null]]` |
| a bare `Map` (`@any *Map = {}`) | `["Map", ["=", "Anything", ["=or", "Anything", null]]]`: source's bare Map is that type |
| a `[]` reply | `["List", "Anything"]` |

Read back the same way; `["Map", "="]` reads as a Map whose entry says none. An array in a type's place that is no
type is refused where it's read: `["=t", "List", ["Integer"]]` ("… is no type"), `["Map", "Text"]` ("a Map's
parameter is its entry's type, a tuple's").

Two departures from the steps above, for the user to confirm:
1. **Inside the compiler a generic keeps `genericOf`'s form** (`["=t", name, params]`), as a shape keeps its
   entry list: an internal `["List", "Integer"]` would read as the shape (List, Integer) in the ~70 passes that
   take an untagged array for a shape. The wire's grammar is crossed in one place, src/type_enc.js (`wireType`,
   `typeOfWire`), where a profile's `args`/`re` and a term's definition are written and read, as the tuple form is.
2. **`ty` is unchanged** (step 2 not done): its List and Map tags (`["=t", "List", T]`, by position) go whole in
   each runtime's child, which writes heads; renaming them first would be redone there at once. A function value's
   tag is its `=f`, so it carries the new grammar inside it.

Host documents rewritten: the board's station, git and terminal; the wire host's dir and command (each keeps its
`ty` List tag beside it, `TEXTS`, and writes `TEXTS_TYPE` in its document); the DOM's. Front tests added in
`__tests__/front/types/type_forms.front.test.js` ("a generic in a service document", "… read back").

### Probed (js, erlang, rust alike; rust's outbound send carries its `fr`, as on `main`)

```brevity
sum = (xs List[Integer]) -> List.size(xs)
keys = (m Map[Text, Integer]) -> 1
@fl = () -> &sum
@fm = () -> &keys
@call = (f (List[Integer]) -> (Integer)) -> { return ...f([1, 2]) }
```
```
→ { id: '1', op: 'fl', fr: 'c' }
← { id: '1', re: '#<:~sum>', ty: ['=f', { args: ['List', 'Integer'], re: 'Integer', writes: false }], to: 'c' }
→ { id: '2', op: 'fm', fr: 'c' }
← { id: '2', re: '#<:~keys>', ty: ['=f', { args: ['Map', ['=', 'Text', 'Integer']], re: 'Integer', writes: false }], to: 'c' }
→ { id: '3', op: { call: '#<c:~k>' }, ty: ['=f', { args: ['List', 'Integer'], re: 'Integer', writes: false }], fr: 'c' }
← { id: '1', op: { '~k': [1, 2] }, ty: ['=t', 'List', ['Integer', 'Integer']], to: 'c:~k' }
→ { id: '4', op: { call: '#<c:~k>' }, ty: ['=f', { args: ['=t', 'List', ['Integer']], re: 'Integer', writes: false }], fr: 'c' }
← { id: '4', ex: { call: 'unhandled' }, to: 'c' }
```

A List reply and a List arg are unchanged (`ty: ['=t', 'List', [...]]`, by position). Readied: the six main projects
27,351 of 27,355, the 4 failing in three erlang suites on harness timeouts (the machine slept: 6,877 s and 13,728 s
suites), which pass alone (18 of 18); wire 272, board 375.

## Revised by the user (2027-01-02)

The wire is to be as consistent with the service document as can be (notes/wire-values-carry-their-heads-2027-01-01.md,
"A receiver is headed `"&"`"): the document writes a receiver as a value's head writes it.

| Type | Now | Expect |
|---|---|---|
| an instance of Box | `":Box"` | `["&", ":Box"]` |
| `Actor`, an interface | `"Actor"` / the interface's | `"&"` |

In `wireType`/`typeOfWire` (src/type_enc.js), by `isInstance`; fixed in this child's commit, readied again.

### Answered: receivers (2027-01-02)

Built in the child's one commit (ab08bf113), readied green in one run: the six main projects 27,359, wire 272,
board 375.

| Source | The document writes |
|---|---|
| `@take = (b Box) -> 1` | `args: ["&", ":~Box"]` |
| `@any = (a Actor) -> 1` | `args: "&"` |
| `@opt = (b Box?) -> 1` | `args: ["=opt", ["=or", ["&", ":~Box"], null]]` |
| `@lst = (bs List[Box]) -> 1` | `args: ["List", ["&", ":~Box"]]` |
| a class's `$new` | `re: ["&", ":T"]`; the document's root class `["&", ":"]` (the wire host's File, Dir) |

Read back alike (a remote's instance `["&", "/services/s:T"]`); a document naming its own class's address where a
type stands is refused ("The service document names its class ':T' where a type stands: an instance of it is
["&", ":T"]"). Fixtures and host documents (the DOM's, the wire host's) rewritten.

Found and fixed in probing: a function value whose type names a receiver (`peer = (a Actor) -> 2; @fa = () ->
&peer`) didn't compile ("'&' is not a type"): the type-name check and `addressesIn` walked a function type's
stored wire form raw; both read its profiles back. Front test added.

Probed, js and erlang alike:
```
→ { id: '1', op: 'fb', fr: 'c' }
← { id: '1', re: '#<:~use1>', ty: ['=f', { args: ['&', ':~Box'], re: 'Integer', writes: false }], to: 'c' }
→ { id: '2', op: 'fa', fr: 'c' }
← { id: '2', re: '#<:~peer>', ty: ['=f', { args: '&', re: 'Integer', writes: false }], to: 'c' }
→ { id: '3', op: 'mk', fr: 'c' }
← { id: '3', re: '#<:~Box:1>', ty: ':~Box', to: 'c' }
```
Rust the same, but for `f(Box())`, which fails to build on `main` too: filed
`fix-rust-a-function-value-given-a-new-instance-fails-to-build` in Exterminate. An instance's `ty` is unchanged
here: heads come with each runtime's child.
