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

## Decisions (2026-12-13, the user's)

- A regex literal's type is `Regex`. A Text or Blob method's pattern arg of its own kind may be one.
- File and Dir are the host's, never the compiler's: their protocol comes from the host's
  documents (`opre/file.mjs`, `opre/dir.mjs`), as every test that compiles them passes them. Dir's
  document says what an entry is: its instance's `":[*]"` node (every `:[key]`, by the encoding's
  rule for a node under a node), File's instance.
- `typed-tree-check-mode-compares-inference-with-ty` to Nope.

## Step 1 (2026-12-13)

The typer types every node; an untyped one is the "no type" compile error, raised at the end of
validate's checks (after them, so a check's own message comes first). `npm run test`: js, erlang,
rust and browser green (35711), opre green (98); dom 728 of 730 (Blocked, below). Generated code
identical to `main` (de96646f) over every matrix shape and program, per target (9711 and 51).

Rules added, beyond the ones listed under Done: sends on a union, by each member, joined; a
callee naming a type or class is no value (`Box(…)`, `*T(…)`, `Text("a")`); a cell construction's
type from the encoder (`cellTypeEnc`); silent fields, named args by key, sigil reply fields by
name; `if`s: a branch ending in a bind, one with no `else` as a value (`T | null`), branches that
differ (their union), a branch's `null`; `[]` with `List[Anything]`; `class` at file level and in a
class (names.js binds it); a class block's inherited functions (`forwardFnDecls`, names.js binds
them to their declarations); remote parents (`remoteLayers`, a stub's `remoteReturns`); a
documented class's instances (parents in the same document, published params, sub-services);
a dependency answering as its document's class of its name (`use document`); a class a supplied
document names bare (`body`); `__tick__`; constructor `super(…)`; write chains; `MemberFnRef`;
`closure_ref` (names.js binds it); `parts`; `CellAddress`; a void `catch`; `BareTypeDecl`; terms
by their qualified name (`W::X` beside `X`).

## Step 2 (2026-12-13)

These read `ty`, their scope building deleted: `checkTextArgsAndOperands`, `checkListMethodArgs`,
`checkTypeFieldAccess`, `checkTypeDestructure`, `checkDeclaredReturns`, `checkReplyAnnotations`.
Changes they make:
- `f() + 1`, `f` replying Text, is refused as `"a" + 1` is (`functions/return_shapes.test.js`).
- A field read through a cell is checked (a cell param's `coords.x` on a positional term:
  "Type 'Point' has no field 'x'").
- A destructure of a cell holding a term reads it by its spread
  (`types/type_actorization.test.js`: `(cx, cy) = ...coords`).
- A replied operator typed `Anything` needs its type written, as one no rule types does.
Generated code still identical to `main` per target (9711 and 51); js 8941 green.

Tried and backed out: one null check on `ty` (`walkGuarded` deleted). It refuses programs it never
saw, each a decision: filed `the-null-checks-read-every-value-s-type` (top of To Do).

Left, and why it's in step 3: `refuseUntypedBinds`, `typeUntypedBinds`, `markCallValues`,
`valueTypeOf`, `destructureSlots`, `repliedTypes`, `typeLambdaParams`, `typeSlotLambdas` (about 600
lines) write `valueTypeEnc`, `typeBind` and `typeSlot` marks where `inferType` has no answer under
their own scope; codegen reads those marks. Reproducing that selection from `ty` keeps the scope.
They go when each codegen reads `ty` (step 3), their messages moved onto checks reading `ty`.
`validateBody` threads its own `typeEnv` (71 uses in validate) through about 1100 lines: reading `ty`
there is a rewrite of it, not a substitution.

Tests changed: `classes/param_capabilities.test.js` read `coords.x` on a positional term (no such
field; validate let it through on a cell param): it replaces the cell whole, and its constructor
arg is a positional Point (`0`, `1`). `types/typing_pass.test.js`: the no-type case is a compile
error.

Filed: `a-spread-destructure-of-a-cell-binds-no-names` (Exterminate).

Branch: +1521/−162 at step 1. Steps 2 and 3 delete validate's and codegen's inference; readied only
once the branch deletes more than it adds.

## Decision (2026-12-13, the user's): follow the DOM, reads on every element

Follow actual DOM and browser behaviour unless a clear principle demands a variance.
- **Reads on `Element`:** `inner_html` and `text_content` move from `TextElement` and
  `ParentElement` to `Element` in the HTML document, so every element has them. A void element
  (`br`, `hr`, `img`, `input`) replies `""` for both, as the browser does. The runtime
  (src/codegen/browser/runtime.js) attaches the reads to every element, not only text and parent
  tags. The two dom tests then compile as written.
- **Writes stay off void elements:** `inner_html <-`, `append_child!` and children stay on
  `TextElement` and `ParentElement`. The variance's principle is no silent acceptance: the browser
  takes a child into an `<img>` and never renders it, and drops it when serializing.
- Not decided here: whether `TextElement`'s Text-only children still earns its variance (a
  textarea with an element child renders and keeps its text).

## Step 3 (2026-12-13)

Resumed once `typed-tree-one-assignability-function` landed (3063d3a5), the branch rebased on it.

Done in step 3 so far (`WIP:` commits e956bb4f and before):
- The HTML document's reads on every element, per the decision above; dom 731 green.
- Typer fixes found by reading `ty` in codegen: a lambda's node holds its type; a send reaches a
  class's public function before a private one of the name (`e.set(0)`, `@set` beside the `set`
  entry); `(x) = o` of a term is a copy, its fields taken only through a spread (`spreadSource`,
  `spreadRead`, src/spread_reads.js).
- `typed(node, ty)` (src/typing.js): a node a lowering makes after the typer takes the type of what
  it stands for. Used by `addConstructHandlers` (the `new@C` constructions and their args) and
  `bare_calls.js` (a read lowered to a call; `&Svc.foo`'s lambda). A spread copy (`{ ...node }`)
  drops `ty`, which isn't enumerable.

Codegen reads `ty`, on every target (WIP commits up to 2026-12-14):
- No codegen calls `inferType`: each reads a node's `ty` through `heldTy` (src/shape_holds.js, a
  shape held as a Tuple). Each target's `buildTypeEnv` builds its scope from the bindings
  (src/names.js `declares`, a declaration's binding), its inference rules deleted (the remote
  destructure, term-field and ObjectConstructor propagation; js's duplicate "annotate explicitly"
  check, which validate makes).
- Nodes made after the typer typed where they're made (`typed`): `lowerAs`'s `as`, its locals and
  the names it reads; outer reads' reply names; a published param's accessor; type-value reads'
  calls; `&Svc.foo`'s args, from the ref's signature. Literal widening (src/assignable.js) keeps
  each node's `ty` with the type it's widened to, its `as` its inner value's.
- Typer fixes `ty` showed: a cell read reaches past a class's function of its name
  (`@title = { return @title }`, names.js `cell`); a term of another file's class by its address
  (`./svc:W:X`); an actor called (`k(4)`) is an actor; a read through a granted entry
  (`x *Integer`) its entry's type; a file binding of an actor typed before the typer runs
  (`typeFileActorBindings` moved ahead of it).
- Rust codegen gaps the types showed, each a Value taken as a native value: an `if` of a scalar
  whose branch reads a cell; a call's reply destructured (its slots, not a term's fields); a reply's
  one value sent through the actor (`.one_as`); a call on an instance.

Then (2026-12-14):
- Validate's inference written for codegen deleted, codegen reading `ty` in its place:
  `refuseUntypedBinds`, `markCallValues`, `valueTypeOf`, `destructureSlots`, `repliedTypes`,
  `inferCallBinds`, `markCallResultTypes`, `markFieldTypes`, `typeRemoteDestructures`, `inferOnly`,
  `singleReturnType`, `blocksIn`, `lambdasIn`, `lambdaReplyTypes`, `soleReplyType`, `oneReplyOf`,
  `forwardedShapes`, `fnOuterTypes`, `buildTypeEnvEnc`, `classMethods`, `docOneValue`,
  `patternNames` (src/validate.js, src/call_types.js). Their one message ("annotate explicitly", a
  bind of a value with no type) is `checkTypedValues`, reading `ty`. `typeLambdaParams` and
  `typeUntypedBinds` copy the typer's binding types onto the nodes codegen reads.
- `src/return_shapes.js` (run by `extract`, before validate) keeps its own scope inference for
  what it needs ahead of the typer; `src/type_value_reads.js` types its calls with `typed` and
  points its names at their bindings (names.js `point`).
- Fixes the reads showed: a Tuple's slot is tagged by what it holds (call_types.js
  `markForwardedReplies`); a lambda written as one expression is walked for its function values
  (type_infer.js `markFunctionValues`), so erlang awaits a reference field's callback in one
  (`w = () -> hh.fn()`); rust takes a call's packed reply as its one value where an inlined
  function's value is bound by its type, and whole where bound as a Tuple (statements.js
  `inlinedCode`), and a lambda's tail does the same (handlers.js `lambdaValueLine`); rust clones a
  bind of a name, and types a lambda arm's binds.
- Left in validate, filed: `validateBody` threads a `typeEnv` of its own through about 1100 lines,
  and `typeSlotLambdas` types a slot lambda's params from it
  (`validate-s-body-checks-read-ty`, top of To Do).
- Branch +2369/−2427 (net −58), rebased on `main` f061336d (the bv board on rust; its
  `markFunctionValues` walking a lambda's body is kept, with a one-expression lambda's added, and
  its complete `if` of an Integer held native beside the branch's scalar `if`s).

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
- Steps 1 to 3 above: the typer the one typing pass, validate's checks and every codegen reading
  `ty`, the inference they had written for codegen deleted. Branch +2369/−2427.
- `npm run test` green before the rebase (36566, opre 98); js green after it (8993);
  `review.mjs` runs the suite on the rebased branch.
- The reply-shape report against `main` f061336d (4207 rows each), no row worse on any target:

  | target | main | branch | better |
  |---|---|---|---|
  | js | 3770 | 3834 | 64 |
  | erlang | 3581 | 3631 | 50 |
  | rust | 2817 | 3031 | 214 |

  Rows turned green, by read (js / erlang / rust): a destructured slot of a function field's call
  (44 / 44 / 39); a call of a term's lambda field in a cell (2 / 5 / –); a rest param, in parens or not (6 / – / 4); a recursive local function
  replying several values (10 / – / –); a Text `if` of a literal beside a recursive call's concat
  (rust 78); a map's concat of a call on an actor (rust 44); a mixed List held as anything (rust 31);
  a lambda's local function called as its value (rust 11); an own function's call, public or named
  `call` (rust 6); programs: a named term reply
  forwarded from an instance's guard (every target), a guarded call on a local bound from a
  nullable cell (js).
  `a-destructure-of-a-function-field-s-call-takes-its-slots-types` (Exterminate) is fixed by them,
  but for rust's class place (below).
- Filed: `validate-s-body-checks-read-ty` (top of To Do; `validateBody`'s own `typeEnv`), and
  `rust-a-class-s-own-function-called-through-a-field-reaches-the-actor` (Exterminate).

### Probed

Every matrix shape (matrix and harvested reads, every form and place) and every matrix program,
compiled by `main` (f061336d) and the branch (4b80dc49), the generated code compared (a cell
reader's lines aside, below):

| target | identical | refused on both | differs | refused only on the branch | compiles only on the branch |
|---|---|---|---|---|---|
| js | 2214 | 74 | 920 | 0 | 46 |
| erlang | 2156 | 74 | 977 | 0 | 47 |
| rust | 1947 | 106 | 1155 | 0 | 46 |

What differs, each from a type the branch knows that `main` didn't:
- a lambda's call reply is tagged (js `_ty_re = ["Integer"]`) and held as its native type in rust;
- a private function's signature carries its reply type (`re: []` becomes `["Integer"]`);
- an instance's cell or published param read drops a needless `as` check (`Box`'s `@count`, `a_n`:
  the lines set aside above, in every shape with a `Box`);
- a mixed List's `ty` is tagged per position; a rest param's `ty` is its tuple's;
- arithmetic on a recursive call's reply is native (no `bv_dyn_arith`, no Decimal preamble);
- a Text literal `.to_string()` in rust;
- erlang awaits a reference field's callback in a one-expression lambda (`main` does in a braced
  one); rust reads an inlined
  function's or a lambda tail's packed reply as its one value.

The report runs each row's code: none worse (above). Run, the shapes compiling only on the branch:
- js: 46 of 46 pass.
- erlang: 46 of 46 shapes pass; the program `a class function's destructured name beside a file
  binding of it` raises (`main` refused it): its `b` reads the file's `b`, as js and rust do on
  `main`: `a-class-function-s-destructured-name-reads-the-file-s-binding-of-that-name`
  (Exterminate).
- rust: 39 of 46 pass. 5 are the class place of a destructured slot of a function field's call
  (`rust-a-class-s-own-function-called-through-a-field-reaches-the-actor`); 2 are a call of a
  term's lambda field in a cell, in a lambda, failing as that read does in every place on `main`
  (`rust-a-term-holding-a-lambda-that-captures-doesn-t-build-in-a-cell`, To Do).

Not probed: shapes outside the matrix's reads, forms and places; programs the suite holds (run by
`npm run test`).

## Sent back from review (2026-12-14)

A regression: the branch doesn't build the bv board, which `main` builds and prints on every
target. `node opre/opre.mjs run kanban/bv --print` stops at compile: "'and' takes Booleans: this
operand is 'Boolean | null'", at `kanban/bv/__main__.bv:1349–1351`:

```brevity
mine = i >= 0 and List.at(claimOwn, i)
if s != "" and here == "active" and mine {
```

The typer types `mine` `Boolean | null` (rightly: `List.at` can miss), and the `and` check
(src/validate.js, `node.boolOp`) refuses a nullable operand. That's against
`notes/nullable-reads-2026-12-04.md`, "Not judged": a `T?` as a condition, a comparison operand and
an `and`/`or` operand each takes a null as it is. A direct operand still passes, through
validate's own `typeEnv`. Reduced, js, erlang and rust alike, `main` (f061336d) beside the branch
(4b80dc49):

| Shape | `main` | branch |
|---|---|---|
| `if s != "" and List.at(own, i) { … }` | compiles | compiles |
| `mine = i >= 0 and List.at(own, i)`, then `if s != "" and mine` | compiles | refused |
| `e = List.at(own, i)`, then `if s != "" and e` | compiles | refused |
| `mine = …`, then `if (mine) 1 else 0` | compiles | compiles |

With that throw made a warning in a scratch copy, it's the board's only stop: the branch's
`--print` is `main`'s line for line on js and on erlang (1058 lines). `npm run test` doesn't
compile the board, which is why the suite was green.

Before readying again:
1. The `and`/`or`/`not` check takes a nullable operand as it is, per the note, written directly or
   bound to a name first. Tests on every target: both forms, compiled and run.
2. Build the board on every target before readying: `--print` on js, erlang and rust, each the
   same as `main`'s.
3. A section saying how each point of this send-back was addressed.

## The send-back of 2026-12-14, resolved (2026-12-15, the user's)

The rule the send-back's step 1 asked for is changed instead: `notes/boolean-conditions-2026-12-15.md`
(decided with the user) refuses a `Boolean?` in a condition or an `and`/`or`/`not` operand, so the
branch's refusal of a bound `Boolean?` is the new rule's, and a `Boolean?` written in place, which
the branch still takes through validate's own `typeEnv`, is refused there by
`a-condition-refuses-a-nullable-boolean` (top of To Do), with the specific message and the tests.
This ticket lands without it.

1. **The check takes a nullable operand as `main` does.** Withdrawn, for the note above.
2. **The board built on every target.** `kanban/bv/__main__.bv` 208 and 1349 resolve the element
   with `== true` (`own = i >= 0 and List.at(claimOwn, i) == true`), valid under both rules
   (9bfa7882). Then `--print` of the branch's board, against `main` f061336d's of the same
   `.kanban`, line for line: js identical (1060 lines), erlang identical (1058, the day before),
   rust identical (a cold build of 5.8 min).
3. This section.
