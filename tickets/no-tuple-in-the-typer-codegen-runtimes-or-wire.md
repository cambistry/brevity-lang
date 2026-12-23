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

## Blocked

2026-12-23, taken and parked before any code (no branch): the first question, how the tree holds a
rest param's type in its body, is the language's, and no default settles it.

`f = (...xs) -> xs` is one body for every call: `f(1, k: "a")` and `f("x")` reply different slots.
Every value in the tree is typed, so `xs`, `xs[0]` and `xs.k` inside `f` need a type that isn't a
tuple marker. Options:

- **A. A rest marker the call resolves.** `xs`'s binding is typed `rest of f`, a placeholder; a read
  of a slot of it (`xs[0]`, `xs.k`) is typed `slot 0 of f's rest`. At each call the placeholder is
  bound to the call's args, slot by slot, and the call's reply type is substituted through it. The
  body is typed once and emitted once; its slots' tags travel at run time as they do. It's a type
  variable, bound only by a rest.
- **B. The function typed per call.** Each call with a new args shape types `f`'s body again with
  `xs` its args' slots: every name in the body has a concrete type, per call. Codegen still emits one
  body, so the tree holds several typings of one body, and a target reading a slot's type in it has to
  pick the call's.
- **C. A rest is typed by its declaration** (`...xs (Integer, k: Text)`), so it isn't per call. That
  contradicts decision 4 ("a rest param is typed per call").

Leaning A: the reply is the only place a call sees the body's types, the body stays typed and emitted
once, and the placeholder is a type, not a tuple.

Also offered: split the rest param into its own ticket, so this one goes ahead now with the rest
(the typer's other `'Tuple'`s, the held cells, the temps' bindings, one predicate, the runtimes and
the wire), with a rest param typed `'Tuple'` until the split lands.

Next: the answer into this ticket as a decision; then a branch from `main`.
