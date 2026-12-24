---
created: 2026-12-22
assigned: Chriss-Mac-mini
commit: https://github.com/cambistry/brevity-lang/compare/main...t/ty-is-the-one-type-field
---
# `ty` is the one type field

notes/codegen-decides-nothing-2026-12-22.md decision 2 (typed-tree-2026-12-09.md decision 1). Depends on
`codegen-decides-nothing-inventory-and-its-check`, `a-bind-is-one-node-its-type-always-set` and
`codegen-reads-a-param-s-and-a-bind-s-type-from-its-binding`.

Codegen reads a type field besides `ty` 568 times, in 206 functions (`typeNameEnc` 336, `typeEnc`
175, the rest `targetTypeEnc`, `outerTypeEnc`, `paramTypeEnc`, …; rust 374, erlang 93, js 80, shared
21), and through a front-end function that reads one 107 times (`rustNameTy` 86): the inventory's
allowlist, `__tests__/codegen/decides_nothing_allowlist.json`. The front end writes seven `*Enc` fields besides (`resultTypeEnc`,
`shapeEnc`, `outerTypeEnc`, `__asTypesEnc`, `attestedAsEnc`, …). A type right in `ty` and
wrong in `typeEnc` is a bug at whichever site reads the latter.

## Work

- Every read in codegen takes `ty` (a node's, a binding's), and nothing after the typer writes the
  old fields. The written type stays on its parse node for the typer alone. The front end's own
  reads are `validate-s-body-checks-read-ty`'s, `one-answer-to-what-a-call-replies`'s,
  `the-receiver-lookups-still-matching-one-type`'s and `the-front-end-types-once`'s.
- The `'Anything'` codegen gives as a type (33, wherever it stands: a fallback, an argument, a written `typeNameEnc: 'Anything'`) goes: a missing `ty` throws as internal.
- The front-end functions codegen calls read `ty` too (`rustNameTy`, `replyTy`, `outer_reads`'s, `subclass`'s through `super_calls` and `service_doc`), or codegen reads `ty` in their place.
- The rust natives stay (the user, 2026-12-16), each chosen by `ty`.
- Gate: generated code identical per target where behaviour is unchanged, or each difference
  named; the check's allowlist for these reads empty.

## Tests (notes/front-end-tests-2026-12-22.md)

- The rule this ticket lowers is tested in `front`, against the tree's contract: the fields it adds
  to the contract (`the-tree-contract-and-its-check`) each with a `front` test, its refusals there.
- Its end-to-end tests narrowed to rendering cases: one per node kind and field value, per target,
  built from source. A shape that only re-checks the rule in a target is dropped once `front` holds it.

## Note from review of `a-bind-is-one-node-its-type-always-set` (2026-12-22)

- `typeEveryBind` (src/validate.js, last of the checks) copies each bind's `binding.ty` into
  `typeNameEnc`, so every bind carries the old field. It sets `ty` there, or nothing: the binding
  has it.
- `declared: true` is set for inferred types too (`typeBind`: a held actor's `b = Box()`, data
  types from `typeUntypedBinds` and `checkTypedValues`), told apart by the hidden `typeInferred`
  flag; `typeEveryBind` deletes `declared` from a declared bind left without a type. `declared`
  means a type written, and the flag goes. The held-actor case is shared with
  `a-typed-bind-of-a-held-actor-is-lowered-once`.

## Decisions

2026-12-23, defaults taken in starting it (a census of the corpus the js project compiles: each
node kind's type fields against its `ty`).

1. **Every node codegen reads a type of carries `ty`**, set once the checks have run (validate's
   last pass, where `typeEveryBind` stands): a bind by its binding (`bindTy`, as now); a slot (a
   param, a destructured item, a class's param, a type's field) its binding's where it has one,
   else the type written for it; a cell's declaration (`RefDecl`, `StateVarDecl`, `BareTypeDecl`)
   its binding's; a reply, a cell's notify, an outer write, an `as` clause the type they carry.
   Codegen reads `ty` alone.
2. **A lambda's param written `Actor`, given an instance of a class where the lambda is passed,
   is typed as that class** (the typer's `paramTy`, as its binding is): codegen follows it. A
   lambda is passed in one place, so the narrowing is exact. Each generated difference is named
   in Done.
3. **An `as` attested on a value (`attestedAsEnc`)** is a type other than the value's own: it
   becomes the value's `AsExpr`, whose `ty` is the attested type, as an `as` written in place is.
4. **A function's written reply type (`returnTypeEnc`)** is read off its `ty`, the function's
   profile.

## Done

Codegen reads `ty` alone: the allowlist holds no entry under this ticket (61 `field`/`helper`/
`anything` places when it started). A missing type throws `internal: a value reached codegen with
no type` (`knownTy`, src/codegen/enc_names.js), never `'Anything'`.

- The front end decides once what codegen used to work out per target (src/carried_ty.js
  `tagFunctions`): a declared function's reply tag (`replyTag`), its clause's type (`sigTy`) and
  its type as a value (`valueTy`, every clause's). They are contract fields
  (src/tree_contract.js `FunctionDecl`; `__tests__/front/functions/function_types.test.js`).
  `fnSignatureForm`/`fnValueForm` moved to src/fn_forms.js, the front end's.
- An attested `as` (`attestedAsEnc`) becomes the value's `AsExpr` (src/as_check.js, the sweep
  at the end of `lowerAs`), or goes when the value already is that type.
- A statement `if` as a body's tail is typed by what falls through (src/typing.js `fallThrough`).
  A silent signature's call replies nothing.
- Rust holds a value of no native type as `Value` by its representation (`holdAsValue`), not by
  passing `'Anything'` as its type.
- The JS and browser test runners read the file's params off the lowered tree, where `ty` is.

Gate, over the 4,055 sources the suite compiles (12,165 outputs): the same sources refuse on `main`
(e893c01dd) and the branch, with the same messages. 242 outputs differ (js 117, erlang 36, rust
89), each of these kinds:
- Cells and params typed by their binding (the decisions above; a cell `validate-s-body-checks-read-ty` types is tagged statically, `Actor`'s `*`), lambda params written `Actor`
  narrowed to their class (decision 2), Rust fn args tagged by their signature, Rust's BigInt
  descriptor copied, Erlang's outer writes tagged statically, a Rust outer read untyped, and
  `b.who() == "public"` compared natively.
- An `as` claimed on a value checked where it stands (decision 3: 5 sources, every target). On
  `main` JS and Erlang refused a wrong value with a bare `error` and Rust replied the type's
  default (`0`). Now every target replies `as Text: got Integer`
  (`__tests__/keywords/as_on_arg_values.test.js`).
- Rust converts a typed branch bind of a field read off an `as` (`(… as Col).slug`).
- Erlang tags a List callback's element by its List's element type, and sorts tagged statically.
- Erlang's body tail skips the statements a pass adds after a write (`FnReplay`, `CellNotify`): a
  callback ending in a cell write replies nothing, as on JS and Rust.
- Static tags where the value was read at run time: a new instance by its class (`File`, `*`,
  `./svc:Counter`), a lambda's args by its type, an `as` function's args, an own call's args on
  Rust (`Pub__pub`, as Erlang already tagged them), a statement `if`'s tail (`"null"`, which is the
  value when it falls through), a tuple tail by its shape, a coerced cell by its declared type.
- Erlang knows a class's coerced cells by name (`coercedCells`), not by an `'Anything'` type.

Named per-target decisions this branch adds or touches:
- Erlang `coercedCells`: a call's kind, under `the-lowered-tree-names-each-call-s-kind`.
- Erlang `ADDED_AFTER_WRITE` in the tail rule, which JS, Erlang and Rust each decide:
  `a-body-s-trailing-statement-as-its-value-is-decided-once` (top of To Do).

Left, filed:
- `an-anything-tag-left-in-a-runtime-is-each-decided` (top of To Do): the three `'Anything'` tags
  no tree type settles: a write's reply to a structured cell (`*Anything`, every runtime: wire
  design), a browser host value, and a generic param's in-process guard. The allowlist entries
  name it.
- `a-tail-if-that-may-fall-through-replies-alike-on-every-target` (Exterminate): `if c { return 1 }`
  as a tail. Erlang doesn't compile it and Rust replies `re: []`. The same on `main`.

### Probed

Run on js, erlang and rust, on `main` (e893c01dd) and the branch.

| Shape | main js | main erlang | main rust | branch js | branch erlang | branch rust |
|---|---|---|---|---|---|---|
| `Text.size(x as Text)`, `x Integer \| Text` given `5` | ex `error` | ex `error` | `re: 0` | ex `as Text: got Integer` | same | same |
| the same given `"abc"` | 3 | 3 | 3 | 3 | 3 | 3 |
| `List.first(xs) as Text` in an arg, an Integer first | ex `error` | ex `error` | `re: 0` | ex `as Text: got Integer` | same | same |
| a class's function, `x as Text` on its Integer param | ex `error` | ex `error` | `re: 0` | ex `error` | ex `error` | ex `error` |
| tail `if c { return 1 } else { return "two" }` | 1 / `"two"`, typed | same | same | same | same | same |
| tail `if c { @v <- 1 } else { @v <- 2 }` in a write | `#<:>`, `*` | same | same | same | same | same |
| a private fn's tail if, through a public one | 2 | 2 | 2 | 2 | 2 | 2 |
| own call passing a new `@Pub` (`ask(@Pub())`) | `"public!"` | same | same | same | same | same |
| a lambda in `List.map` calling a local lambda | `[6, 8]`, List of Integer | same | same | same | same | same |
| a lambda writing a cell, then the cell read | 7 | 7 | 7 | 7 | 7 | 7 |
| tail `if c { return 1 }`, falling through | `null` | doesn't compile | `re: []` | `null` | doesn't compile | `re: []` (filed) |
| a coerced cell's call (`cast = inner as { … }`, `classes/wrapped`) | passes | passes | passes | passes | passes | passes |

Not probed: the browser target (the suite runs it), a deferred (`-->`) path beyond the suite's.
