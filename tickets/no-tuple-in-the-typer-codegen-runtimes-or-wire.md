---
created: 2026-12-23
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
  call) is this ticket's first question.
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

- **`Tuple` is retired from the language** (the user, 2026-12-23): no type, constant, builtin
  name, tag or runtime kind called `Tuple`, in the compiler, the generated code, the runtimes or on
  the wire. Source spelling `Tuple` is an ordinary unknown name (resolve error), with no
  dedicated diagnostic. A grep of src/ for `'Tuple'`/`"Tuple"` finds none.
