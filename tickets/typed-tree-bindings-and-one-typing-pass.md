---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/typed-tree-bindings-and-one-typing-pass
---
# Typed tree: bindings and one typing pass

Phase 1 of `notes/typed-tree-2026-12-09.md` (decisions 1 to 3). Waits on
`typed-tree-inventory-validate-passes-by-what-they-need-of-types`; re-scope from its findings
before starting.

Want:
- A name refers to its binding (a param, a local, a cell, a capture), the binding holding the
  name's `ty`. A capture is a reference to the outer binding.
- One pass gives every expression and every binding its `ty`, an Opre type encoding
  (src/type_enc.js): binds, flow narrowing (after a null guard, in an `if`'s branches), receivers'
  classes (`receiverClassesBy`), call replies (declared, or to a fixed point over the file's
  functions), a lambda's params from where it's passed. A node it can't type is the one "no type"
  compile error.
- It runs alongside today's passes: nothing reads `ty` yet but the check mode
  (`typed-tree-check-mode-compares-inference-with-ty`).

Tests: the typing pass's `ty` for each shape of the reply-shape matrix's reads, in each place.

The reply-shape matrix's report (`the-reply-shape-matrix-builds-through-each-target-s-compiler`)
is read before and after: no row worse, the rows turned green named in the Done section.

## Decision (2026-12-09, the user's): re-scope and go on

In a self-supervised run, the re-scope is written into this ticket and the work starts at once; the
user reviews the scope with the work in Review.

## Re-scoped (2026-12-10), from `notes/typed-tree-pass-inventory-2026-12-10.md`

Supersedes the Want above where they differ.
1. **Bindings come from name resolution.** `resolveNames` (src/names.js) holds every scoping rule
   (block order, forward-bound cells and functions, nested actors, builtins); its scopes hold a
   binding a name (`name`, `kind`, `decl`), and each name it resolves points to its binding
   (`binding`, not enumerable). A capture is the outer binding itself. No second scope walker.
2. **The typing pass runs at the end of `validate`, on the tree codegen sees** (`compileAst`,
   before `holdShapesAsTuples`): the lowerings after today's typing change the tree (the
   inventory's D.6), and the check mode compares there and in codegen. It resolves names again on
   that tree, then types it. Moving it to decision 4's place is phase 2's.
3. **`ty`** (not enumerable) on each expression and each binding; a function's reply on the
   function (`replyTy`, its entry list); a call's `ty` its reply, one value collapsed to its type
   (notes/opre-one-slot-tuple-2026-12-09.md). A binding says whether its type is written or
   inferred (`declared`, the inventory's D.8).
4. **Typing is by bindings, not scopes:** a name's `ty` is its binding's, narrowed where the walk
   stands (after a null guard, in an `if`'s branches). A function's reply and a member's type are
   typed when first asked for, once; a cycle (recursion) leaves the recursive path out of the
   reply, as a fixed point does.
5. **A node it can't type** has no `ty` and is listed on the program (`untyped`, not enumerable,
   with its line). Not an error in phase 1: nothing reads `ty` yet but the check mode, which
   reports them. It becomes the one "no type" error when codegen reads `ty` (phase 2).
6. **Tests:** the matrix's reads (`__tests__/types/reply_shapes.js`, from
   `the-reply-shape-matrix-builds-through-each-target-s-compiler`) in each place, each read's `ty`
   at its reply against the read's written `ty`; and the rules named one by one (narrowing,
   captures, recursion, lambda params from where passed). The matrix test waits on that ticket
   landing.

## Re-scoped (2026-12-12, the user's): one typer, replacing the others

`notes/typed-tree-one-typer-2026-12-12.md` supersedes the plan above where they differ: the pass
doesn't run alongside today's inference with a check mode, it replaces it. The user: "less code,
more correct", and no double-check run on every compile (the matrix belongs in the test suite).
1. The typer types every node of the suite and the matrix; `untyped` becomes the "no type"
   compile error (item 5 above, now).
2. Validate reads `ty`: `valueTypeOf`, `inferExpressionTypeEnc`, `scopeTypesEnc` and their callers'
   scope building deleted.
3. Codegen reads `ty`, one target at a time (js, erlang, rust); `inferType` deleted.

Gate for each step: generated code identical to `main`'s over every matrix shape and program, per
target (the scratch comparison in Probed), or each difference a report row turned green, named;
`npm run test` green; more lines deleted than added. `typed-tree-check-mode-compares-inference-with-ty`
isn't needed under this plan (the user's to move to Won't Do).

## Step 1 in progress (2026-12-12)

State on the branch (`WIP:` commits), for resuming:
- The typer runs in validate after name resolution, the imported-type rewrite and
  `resolveTypeNames` (decision 4's place), after `markElementTypes` (moved there: it reads only
  the documents). It's given the dependencies' documents (`remotesParsed`). `typeProgram` no
  longer resolves names; compile_ast no longer calls it.
- After the walk, a sweep lists every value node the walk never reached (`NODE_KINDS`, from
  src/parser_types.js, says what's a node), a name it read through typed by its binding then.
  Untyped nodes still throw `No type for this <node>` at the typer: to move to the end of validate,
  after the checks, so a check's own message comes first.
- `BV_UNTYPED_LOG=<file>` (SCRATCH, with `BV_DUMP_REMOTES`; remove before readying) logs each
  untyped node with its test instead of throwing. Census: the matrix and programs, none; the js
  suite, 1024 outside the mutation test (from 3857).
- Rules added since: dependencies by their documents (a dependency's name its path, a destructured
  member its document's one value or reply, a destructured class an instance at
  `<path>:<Class>`, `Svc.Counter(…)` the same, a send by `receiverDoc` or the class's document,
  a documented term's fields by `__typeDecls`); names.js binds a `viaClass` name in its class and
  resolves a constructor clause (`actorDef`) as an actor; the typer walks clauses,
  `constructorBody`, `asClauses`; a clause call and a `constructs` call an instance
  (`classEncIn`); an overload family's send each clause's function's reply, joined; an outer
  base's read its `outerTypeEnc`; `*T(…)` a T; a named args bag's fields walked; `NoMatch`,
  `Fail`, `Decline`, `LabelInvoke` leave (no value, never untyped); `FnAddress` and
  `closure_ref` moved from `inferType` into `typeByRules`; live text, template parts,
  `RequestFrom`, `ObjectMerge`, `EntryAddress`, `sortBy`, `catch`, elements in the typer (moved
  into `typeByRules` when `inferType` goes: there now they change validate's answers).
- Since: sub handlers' params by their subject; documented callbacks' and term fields' params
  passed to lambdas; shorthand args (`f(:key)`) and sigil reply fields bound by names.js; a
  constructor body name-resolved (it wasn't); coercions (`db = Store as { … }`) by their
  interface, a coercion with a constructor a class; overloaded functions by every clause; silent
  functions reply `[]`; term destructures by fields; mutual recursion (`p`/`q`) left unsettled
  until the outer fixed point; a class's function through its parents (here, or a documented
  parent's); File/Dir by their protocol (no host document exists: a gap). Census 539.
- Found: a parent class's document from a destructure-only `use :T = "svc"` isn't in
  `remotesParsed` (it's `{}`), so `u.get()` on a child of it has no type, on `main` too.
- Open for the user: a regex literal's type (`/\d+/`, only a Text method's pattern arg; no
  builtin names it).
- Left (census): callees whose function's reply is untyped (cascades), lambda params given no
  type, destructured items of an untyped source, unbound names (`WebView`, `Y_singleton`,
  `get.`), regex, non-live `closure_ref`, singleton classes (`*_singleton`), `Dir`/`File` cells,
  `ServiceCoercion` names, `Function` nodes, `if`s over them.
- Then: the two typing_pass tests that read `ast.untyped` rewritten; the "no type" error tested;
  the full suite; generated code against `main` per target.

## Done

On `t/typed-tree-bindings-and-one-typing-pass` (`WIP:` commits):
- `src/names.js`: scopes hold a `Binding` a name (`kind`, `name`, `decl`); each name it resolves
  (identifiers, refs, sets, a reply's shorthand and spread names) points to its binding (`binding`,
  not enumerable). A capture is the outer binding itself.
- `src/typing.js`, `typeProgram`, run in `compileAst` after validate, before `holdShapesAsTuples`:
  resolves names on that tree, then gives each expression a `ty`, each binding its `ty` and
  `declared`, each function its `replyTy` (entry list; a call's `ty` its reply collapsed). Walks
  each function once, on demand; narrows after a null guard and in an `if`'s branches; types a
  lambda's untyped params from the param it's given for; finds an instance's class by its
  address (a public one's selector, a private one's `~name`); a recursive call's path left out,
  then the function walked again with what it found, to a fixed point. What it can't type is listed
  on `ast.untyped`.
- `src/type_infer.js`: `inferType`'s rules that type a node from its parts are `typeByRules`,
  shared with the pass; `joinBranchTypes` the `if` join; `bodyTail` a body's last line that can be
  its value (`bodyValue` built on it). A `map` written last is a value there (the parser refuses one
  unused), an `over` a statement.
- `src/validate.js` `typeBind`: the four rewrites of an inferred bind into a `TypedAssign` mark it
  `typeInferred`, so the pass types it by its value and calls it inferred (the inventory's D.8).
  `typeSlot` marks a destructured name validate types by inference the same way (five places), and
  the pass types it by its slot of the value's reply (a List's head its element, its rest the
  List); one whose value is a recursive call is on that path, left out until the reply holds. A
  local recursive function replying several values, destructured, typed `Anything` before this;
  untyped nodes over the matrix's shapes fall from 322 to 264.
- A List literal's `ty` is the types it holds, distinct (the note's rule); `inferType` keeps the
  first element's: the check mode will show where they part.
- Static types against the matrix's written (wire) `ty`: every read of the matrix in every place
  admits its written type (1522 of 1522 shapes, `__tests__/types/typing_pass_matrix.test.js`),
  and every harvested read that compiles (3045 of 3045 with them, by a scratch run; 92 harvested
  shapes don't compile, on `main` too). A static type admits a value's tag: the same, `Anything`,
  `Actor` an instance's, a union one of whose members does, `Tuple` any tuple, a List type each
  element's tag by position (notes/opre-list-tags-2026-12-10.md), entry by entry. Where a binding allows more than the value holds (`Integer | null`, `Anything`),
  the static type admits the written one, not equal to it, as the note's "Anything is a property of
  a binding" has it.
- `__tests__/types/typing_pass.test.js`: bindings and captures, written against inferred, narrowing
  after a guard and in branches, a recursive function's reply, a call on an instance, a lambda's
  param from where it's passed, a destructured name (of a call, of a recursive one), a node listed
  untyped.
- Rebased on `main` de96646f (the reply-shape matrix landed). `npm run test` green: 36441 and opre 98.

### Probed

No codegen reads `ty` yet. The changes codegen could see: `bodyValue` taking a `map` written last
as a value, and `typeSlot` (the same `typeEnc`, plus a non-enumerable mark). Every matrix shape
(matrix and harvested reads, every form and place) compiled by `main` (de96646f) and the branch,
the generated code compared:

| target | identical | refused on both | differs | refused only on the branch | compiles only on the branch |
|---|---|---|---|---|---|
| js | 3117 | 120 | 0 | 0 | 0 |
| erlang | 3117 | 120 | 0 | 0 | 0 |
| rust | 3088 | 149 | 0 | 0 | 0 |

The reply-shape report, before and after: the code each row builds is identical, so no row is
worse and none better. Not run: nothing a target runs changed, so no shape was sent.
