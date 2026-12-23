---
created: 2026-12-23
blocked: design
---
# No `Tuple` in the typer, codegen, runtimes or wire

Split from `tuple-is-no-type`, which settled the source (notes/tuple-is-no-type-2026-12-23.md): a
bind takes one value, `...t = v` holds a tuple, `f(t)` spreads, `...t` of a tuple refused. What it
leaves is `'Tuple'` as the compiler's own type, from the typer to the runtimes.

## Want

- **The typer hands out no `'Tuple'`.** `src/typing.js` `TUPLE`, `ObjectMerge` typed `'Tuple'`
  (its merged slots instead), `shownValue`'s `'Tuple'`.
- **A rest param is typed per call** (decision 4): its slots as its caller's args are. Its binding
  is `'Tuple'` today (`f = (...xs) -> xs`: `xs` `'Tuple'`, and `f(1, k: "a")` replies `'Tuple'`), so
  a call of a function reading its rest needs the rest's type substituted at the call. How the
  tree holds a rest's type in the body (a marker resolved per call, or the function typed per
  call) is this ticket's first question. With it, a rest forwarded spreads as any tuple does:
  `g = (...xs) -> f(xs)` is refused today (`'f()' … Got 1 positional`), `xs` having no slots.
- **The file's held cells:** `src/parser.js` `lowerBodyDestructures` declares a file-level
  `...t = v`, and each destructure's held value, a cell typed `'Tuple'`; `src/typing.js` types
  such a cell by its value.
- **Every bind typed in the tree** (the contract, printContract): the binds `src/as_check.js`'s
  `lowerRest` writes (`...t = two()`, `a, ...more = two()`, the `asraw*_r` temps) carry
  `typeNameEnc: 'Tuple'` and no binding, so `printBinds` throws "bound with no type" for them.
  The same for `src/tuple_slots.js` and `validate.js`'s `localObject` temps.
- **Codegen reads a tuple from its slots' types,** not a `'Tuple'` marker: `src/shape_holds.js`
  `held`/`heldTy`/`holdShapesAsTuples`/`rustNameTy` turn a shape into `'Tuple'` for codegen. About
  150 literal reads in src/ (rust 44, erlang 26, js 28, as_check 18, validate 10, call_types 4…)
  and 175 `held`/`heldTy` calls. One predicate, decided in the front end
  (notes/codegen-decides-nothing-2026-12-22.md), never a per-target copy.
- **No `Tuple` in the runtimes or on the wire:** `ENC_KINDS` in `src/codegen/ty_tags.js`, js
  `_bvTupleTags` and `_bvTyOf`'s `'Tuple'`, erlang `bv_as_kind`/`type_member_of`/`bv_dyn_`, rust
  `bv_as_kind`'s `"Tuple"`, `enc_names.js` SCALARS, `dom_documents.js` (`data`,
  `bounding_client_rect`).
- **`Tuple` is no builtin type name** (`src/ast.js` `BUILTIN_TYPE_NAMES`), and the parser's
  dedicated `'Tuple' is not a type` (src/parser.js ~1020) goes, its tests asserting only that the
  form errors. Both wait on the compiler writing no `'Tuple'` itself: taken out first, the
  `as_check` temps fail name resolution (25 front/js failures).

## Done when

**`Tuple` is retired from the language** (the user, 2026-12-23), shown by each of:

- **Nothing stands in its place.** No type, constant, builtin name, tag or runtime kind for "a
  tuple" in the compiler, the generated code, the runtimes or on the wire: a tuple is described
  only by its slots' types. `Tuple` written in source is an ordinary unknown name (a resolve
  error, no dedicated diagnostic). A grep of src/ for `'Tuple'`/`"Tuple"` finding none is a check
  on this, not the criterion: a renamed marker fails it.
- **A rest param is typed per call:** `f = (...xs) -> xs; f(1, k: "a")` replies
  its args as given, `ty` their types slot by slot, never a tuple tag, on every target (the first
  question's answer in the ticket).
- **Every bind is typed in the tree:** `printBinds` throws for none, the `lowerRest`,
  `tuple_slots.js` and `localObject` temps included; `front` tests for each.
- **One predicate** for "this value is a tuple", decided in the front end and read by every
  target; the decides-nothing check counts no per-target copy.
- **On the wire, slot by slot:** a tuple in an `Anything` slot goes out with its slots' `ty`
  (notes/tuple-is-no-type-2026-12-23.md), a runtime test on every target.
- `npm run test` green; the reply-shape report no row worse.

## From `tuple-is-no-type`'s review (2026-12-23)

Three rust bugs in reading a held tuple, on `main` too (with `t = (…)` binds there); js and
erlang reply right. Rust's tuple reads are this ticket's to rewrite, so each wants a runtime test
with it:

```brevity
two = () -> { return 1, 2, k: "a" }
@arith = {
  ...t = two()
  return 1 + t[1]          // rust build fails: `&BigInt + &Value` (the slot read not converted)
}
@captured = {
  ...t = (1, k: "a")
  run = () -> t.k
  return run()             // rust: ex "as Text: got null"; js, erlang: "a"
}
@branched = (n Integer) -> {
  ...t = if (n > 0) (1, k: "a") else (2, k: "b")
  return t.k               // rust: re null; js, erlang: "b"
}
```

## Decisions

2026-12-23, the user, on how the tree holds a rest param in its body: **it has no type; it's a
tuple.** `f = (...xs) -> xs` holds the caller's args. `xs` is a tuple, so its binding carries no
`ty` and no placeholder for one (the leaning toward a "rest of f" placeholder type is dropped). Its
slots are typed per call, by that call's args (notes/tuple-is-no-type-2026-12-23.md: "its slots
typed per call as its caller's args are … each slot tagged as it came").
  notes/list-spread-and-gather-2026-12-23.md agrees: "An untyped rest is a tuple; a rest typed `List`
  is a List. A rest param likewise." A `List`-typed rest gathering is that note's, not this ticket's.
- Reading, to be checked in the work: the tree marks the binding a tuple, which is not a type, and a
  call types its reply from its own args where the body forwards or reads `xs`. Inside the body a slot
  read (`xs[0]`, `xs.k`) is that call's arg, and its tag travels with it at run time. The contract's
  "every bind typed" holds for a tuple's binding by its slots, not by a `ty` of its own.

## Blocked

2026-12-23, claimed, its worktree made, no code. Before any: **what is a rest function's own type,
its profile?** The decision above settles `xs` in the body; a profile is a type that goes on the
wire, so it takes no default (central design).

Today `allOf = (...ys) -> { return ys }` is typed `["%f", { args: ["Tuple"], re: "Tuple" }]`, and
its service document (a handler `@hs = (...ys) -> { return ys }`) says
`{ args: ["Anything"], re: ["Anything"] }`, one arg, which it isn't. With no `Tuple`, the typer
needs something for each:

- **args:** any number of args, each its own type.
- **re:** for `return ys`, the call's args; for `return ys, 1`, those and an Integer.
- **a call from elsewhere** (`v = Remote.hs(1, 2)`; a function value held in an `Anything` slot):
  slots known only when it runs.

Options:

- **A. A run of slots, `["%many", T]`**, the tag notes/plover-tagged-forms-2026-11-24.md held for "a
  variadic run in an entry list … when something has one". The profile is
  `{ args: [["%many", "Anything"]], re: [["%many", "Anything"]] }` (`return ys, 1`: `re: [["%many",
  "Anything"], "Integer"]`). It describes slots, each `Anything`, their count the value's: the same
  shape a List's scatter has (notes/list-spread-and-gather-2026-12-23.md: "Each scattered slot is
  typed by the List's element type … the count is the value's"), `...t = ...list` being
  `[["%many", "Integer"]]`. A call here whose callee replies its rest is typed by its own args
  (`allOf(x, k: "y")`: `(Integer, k: Text)`); a remote's, by the document.
- **B. `Anything` in the document, as today,** and nothing in the typer's profile: a rest
  function's type stays unwritten. Leaves the document's one-arg claim wrong.

Leaning A: it's a description of slots, not a tuple type, and the List scatter needs it anyway.

Also offered again: split the rest param (its profile and typing per call) into its own ticket,
this one going ahead now with the rest, a rest param held as today until that lands.

Next: the answer into this ticket as a decision; then the worktree from `main`.
