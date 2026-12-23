---
created: 2026-12-23
commit: https://github.com/cambistry/brevity-lang/compare/main...t/no-tuple-in-the-typer-codegen-runtimes-or-wire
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

2026-12-23, the user, on a rest function's own type: **A, a run of slots, `["%many", T]`**, "but
definitely revisit" (`revisit-a-rest-function-s-type-as-a-run-of-slots`, To Do). The profile of
`(...ys) -> { return ys }` is `{ args: [["%many", "Anything"]], re: [["%many", "Anything"]] }`;
`return ys, 1` is `re: [["%many", "Anything"], "Integer"]`. A call here whose callee replies its rest
is typed by its own args (`allOf(x, k: "y")`: `(Integer, k: Text)`); a remote's, by its document.

## Done

On `t/no-tuple-in-the-typer-codegen-runtimes-or-wire`.

- **No `Tuple` anywhere.**
  - The typer's `TUPLE` is gone.
  - So are `'Tuple'` in `ENC_KINDS`, `SCALARS` and `BUILTIN_TYPE_NAMES`, and every runtime's
    `Tuple` kind and expected-`Tuple` tag clause (js `_bvAsKind`/`_bvTupleTags`, erlang
    `bv_as_kind`/`type_member_of`, rust `bv_as_kind`/`tag_fits`).
  - A tuple has no kind: its tag is its slots'. An `as` error still names it "a tuple".
  - `Tuple` in source fails as `Foo` does (`'Tuple' is not a type`, from name resolution); the
    parser's own check is gone, and its two front tests assert only that it errors.
  - `grep -rn "'Tuple'\|\"Tuple\"" src` finds nothing.
  - Kept: rust's `Value::Tuple`, the variant that holds a tuple's slots with their layout beside
    them, as js's `BvObject` does. It is plumbing, not a kind or a tag.
- **A rest param is typed per call.**
  - Its binding is `[["%many", "Anything"]]`, a run of slots (decision 2). `byRest` types a
    call's reply from its own args: `allOf(x, k: "y")` is `(Integer, k: Text)`.
  - So a call replying its rest is several values, as `pair()` is. It is refused in a bind or
    beside another value, and passed on whole (front tests in `tuple_held.test.js`;
    `rest_param_whole.test.js` on every target).
  - The reply-shape matrix's two rest-lambda rows now expect that refusal.
  - Passed as an arg, a rest spreads into the callee's args (`firstOf(xs)` is `xs[0]`'s value;
    on `main` it was the tuple).
- **One predicate.** `isTupleTy` (`src/shape_holds.js`) is the only test of "is a tuple", read by
  every target; `held` and `holdShapesAsTuples` are gone. The decides-nothing allowlist only
  shrank.
- **Every bind typed.** The checks' binds (a call's reply bound to be taken apart, a spread
  bind's rest and merge, `__tuple_slot`, `__built_object`) carry their binding and type.
  - `bind.test.js` "a bind the checks write" prints each one.
  - A spread bind's rest and merge are `typeInferred`, not `declared`.
  - A named-only shape is `[{…}]`, never a bare map.
- **On the wire, slot by slot.** A tuple in an `Anything` slot goes out as its slots' tags
  (`tuple_wire_tag.test.js`, every target).
  - The DOM document's `bounding_client_rect` replies its eight `Float` fields.
  - `data` takes named slots of any type (a run). `assignable` takes a tuple where a run is wanted.
- **The three rust reads** (`tuple_held_reads.test.js`, every target):
  - `1 + t[1]`: a slot read is a `Value` operand.
  - A captured tuple is stored as `Value::Tuple`.
  - An `if` of tuples gives each branch as `Value::Tuple`.
- Follow-up filed: `declared-marks-only-a-written-type-on-the-checks-binds` (To Do). On `main`
  too, `typedAssign` marks the checks' own binds and a destructure's items `declared`.
- **Codegen writing a type:** rust's `precomputeGuardedFnCall` temp. It was `'Tuple'`; it is now
  the run, `[["%many","Anything"]]`. It is the call's whole reply, as it was.
- **Reply-shape report:** no row worse than `main`, 51 better. Failures on `main`, then on the branch: js 27 → 23, erlang 91 → 75, rust 217 → 184, browser 27 → 23. The matrix has 4617 rows, not 4625: the capture place doesn't fit a read of several values.
- The decision text's `return ys, 1` is built nested, `((...Anything), Integer)`: a held tuple
  beside another value is one value (typed-tree-2026-12-09).

### Probed

Compiled on js, erlang and rust, `main` beside the branch. Run on js and erlang: `re` and `ty`,
erlang equal to js in every row. Rust runs only in the suite's tests (rest, the three reads,
the `Anything` slot).

| Shape | main (js = erlang) | branch (js = erlang) |
|---|---|---|
| rest replied whole, handler, `f(1, k: "a")` | `[1,{k:"a"}]` `["Integer",{k:"Text"}]` | same |
| rest, private function / lambda / class's function, named arg | `[5,{k:…}]` typed by slot | same |
| rest bound `...v = allOf(x, "y")` in a guard | `[5,"y"]` `["Integer","Text"]` | same |
| rest passed as an arg, `firstOf(xs)` | `[5,"x"]` (the tuple) | `5` `Integer` (its slots are the args) |
| `...q = two()`, `:x, ...o = q` | `[1,{y:2}]` | same |
| merge `...m = (...p, j: 3)` | `[4,{a:1,j:3}]` | same |
| a tuple in an `Anything` slot | `{v:[4,{b:"x"}]}` `{v:["Integer",{b:"Text"}]}` | same |
| an actor through an `Anything` param | `:~Box` both | same |
| `1 + t[1]` / captured `t.k` / an `if`'s `t.k` | `3` / `"a"` / `"b"` | same; rust now too |
| `a Tuple = …` | compile error (own check) | compile error, as `a Foo = …` |
| `a = (1, k: "a")` | compile error | same |
| `v = allOf(1, "y")`, `return allOf(1, "y"), 1` | compiled (one tuple) | compile error: 2 values |
| `x as Integer` of `Anything` | `3` | same |

Not probed by running: rust on the probe script (its cases are in the suite).
