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

