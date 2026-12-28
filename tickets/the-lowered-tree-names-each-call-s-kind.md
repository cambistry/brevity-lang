---
created: 2026-12-22
commit: https://github.com/cambistry/brevity-lang/compare/main...t/the-lowered-tree-names-each-call-s-kind
---
# The lowered tree names each call's kind

notes/codegen-decides-nothing-2026-12-22.md decision 1, its "Where" rule 6. Found by
`codegen-decides-nothing-inventory-and-its-check`. Beside
`the-receiver-lookups-still-matching-one-type` (a receiver's class) and
`the-lowered-tree-names-each-function-value-s-arm` (a function value's arm).

What a call is, by its callee's or receiver's form, is decided in each codegen by name sets of
its own:

- `f(args)`: an own function, a construction, a dependency, a destructured member, a value.
  js `genExpr` (`actorFnNames`, `actorNames`, `constructorCoercions`, `dependencyNames`,
  `destructuredMembers`); erl `genExprBody`, `genFunctionCallExpr` (`isLambdaVar`,
  `stateVarNames`); rs `genRustExprBody` (`lambdaVarNames`, `isUnknownLocalIdent`).
- A callee holding an address or a closure, tested at run time: js `genExpr`
  (`typeof … === 'string'`), erl `erlCallValue` (`is_binary`), rs `bv_call_fn`.
- A callee typed `Actor` sent `$new`: js and rs, not erl.
- An overloaded constructor's clause: shared `constructor_clauses.js` `constructorClause`.
- `x.m()`: plover, chain, class member, remote, child, local instance, held. js `genExpr`
  (`childActorVars` and `wrappedChildParams` js only), erl `genDotCallAwait`, rs
  `heldInstance`/`holdsAddress` (erl and rs each their own copy).

The front end settles part: `outerFnCall`/`outerLevel`, `inheritedCall`, `call.plover`,
`wireTarget`, `ActorValue`.

## Work

- Each call node names its kind and target, written once in the front end from the callee's
  binding and `ty`.
- Each codegen emits by it; its name sets for sorting calls go.
- A runtime test on every target for each kind where today's targets disagree.

## Tests (notes/front-end-tests-2026-12-22.md)

- The rule this ticket lowers is tested in `front`, against the tree's contract: the fields it adds
  to the contract (`the-tree-contract-and-its-check`) each with a `front` test, its refusals there.
- Its end-to-end tests narrowed to rendering cases: one per node kind and field value, per target,
  built from source. A shape that only re-checks the rule in a target is dropped once `front` holds it.

## Decisions

2026-12-24, with the user:

1. **Every call is a message to an address:** `to`, an op, its args. No kinds sorted by the
   call's written form. An own function, an enclosing actor's, an instance, a dependency, the
   host, a function value and a `use` member (`use :get = svc`) are each a message to an address.
   Anything local is an address as well as anything remote (notes/function-value-arms-2026-12-23.md
   decision 5: every function value is its rooted address).
2. **The address is static or a value.** A static one is written out whole in the front end,
   as `call.plover` (src/plover.js `lowerRemoteCalls`) does for remote calls today: that lowering
   is carried to every call. A value's address is read at run time, from a binding whose `ty` the
   tree carries.
3. **A construction is an op, `$new`,** sent to a class in this program, a dependency's
   address, or a value typed `Actor`; not a kind.
4. **Inside or outside is the lowered tree's,** universal across targets: inside, under this
   actor, run in its turn; outside, a message whose reply is awaited. An enclosing actor's
   function (`outerFnCall`/`outerLevel`) is outside, at the enclosing actor's address. A value's
   address is settled at run time by the same rule.
5. **An inside call's reply is the same data as an outside one's:** the same tuple, the same
   `ty`. Calling or replying to the host is no different, from a data-flow view, from any other.
6. **A direct call to an inside address is the local-call optimization** (a later epic): it may
   change how a call is delivered, never its reply. Until then every target sends inside calls
   as messages too.

Next: write the decisions into a note (codegen-decides-nothing's call rule), then lower `to` in a
pass after `as_check`, contract its fields, and remove the name sets listed above, one target at
a time.

## From `the-receiver-lookups-still-matching-one-type`'s review (2026-12-24)

That ticket (its decision 1) left the codegen copies of a receiver's class to this one: each
matches one type exactly, so a union (`b Box | Bin`) or a nullable (`b Box | null`) receiver gets
no class there. Most aren't on the allowlist under their own names:

- js: `childActorVars` (src/codegen/javascript/statements.js), `ofClass` (expressions.js).
- rust: `classParams`/`classParamsOf` (a param of a union is held as an actor, sent to by
  `bv_held_send`, not called on its class), `selfSpawnedRefs` binds, `isStateChildCall` (a copy of
  `heldInstance`'s cell part).
- erlang: `classParams`, the cell check at expressions.js (`genErlRefCellSelfDispatch`'s caller:
  `classNameOf`, no null), `selfSpawnedRefs` (a Set, no class), and `selfSpawnedClassMap`, written
  and never made (dead).

Each reads the receiver's class from the lowered tree, as the front end now finds it through
`receiverClassesBy` (src/receiver_classes.js): a union's each class, null dropped.

## Decisions on the address (2026-12-26, with the user)

`notes/every-call-is-a-message-2026-12-24.md` (on the branch) holds decisions 1 to 6;
`notes/bare-is-outside-self-2026-12-24.md` settles its open items 1 and 3.

7. **An own function's call is to self,** its op the function's path (`~two`), in a file, a
   singleton, a class or an instance alike. A function value `#<:two>` called is that message.
8. **A class's own function, called in its code, is to self** too: self is the actor whose code it
   is, an instance included. No binding of itself.
9. **One field, `to`, on every call:** `{ kind: 'static' | 'value' | 'self', … }`. `call.wire`
   (src/wire.js) is folded into it, not kept beside it. How self is spelled on the wire (`to: ":"`
   or none) is the note's open item and doesn't hold this up: each runtime sends a self call as it
   does today.

## Decisions on what isn't self (2026-12-26, with the user)

Decisions 7 to 9 are in `notes/every-call-is-a-message-2026-12-24.md` (on the branch); these
three settle the forms none of `static`, `value`, `self` settled.

1. **An actor of this program is a `static` address, naming its declaration.** `Box(1)` goes to the
   class `Box`, a declared actor that exists before any instance (an-actor-is-an-addressed-tuple
   12-21: "A class is a declared actor shared by its subclasses"); the new instance's address is
   the reply. Within a file the name resolves lexically (bare-is-outside-self), so the compiler
   knows which actor it names. Its wire spelling is still the note's open item. The op stays
   `$new` for now (12-21's empty op `$` isn't taken up).
2. **No addressing by levels: what is outside self has a name.** An enclosing actor's function
   or cell (`helper(n)`, `k` in a class declared in `W`'s instance body) is `static`, addressed by
   the bare name: `{ kind: 'static', name, owner: <its declaration> }`. Which instance answers
   is settled at run time by resolving outward, as for any bare name. That leans
   bare-is-outside-self's open item 1 to "the name as written, resolved outward at each self".
   A runtime's walk up the creation chain (js `#_up(n)`) is delivery, worked out from `owner`,
   not part of the address.
3. **`class(args)` is `$new` to `{ kind: 'self', name: 'class' }`:** the source's own name for
   self's class, which is whatever class self is, settled at run time (a `Lap` instance running
   `Counter`'s code builds a `Lap`). It isn't resolved lexically to a declaration, as decision 2's
   names are. Its wire spelling (`:*` in class-of-and-self-return 11-23, or `class`) goes with
   bare-is-outside-self's open items; each target reaches the class as it does today (js
   `this.constructor`) until then.

## Scope (2026-12-26)

This ticket is the front end. A pass after `as_check` writes `to` (and the wire op) on every
FunctionCallExpr and DotCallExpr. An `&f` (FnRef) is a function value, not a call: it sends
nothing. A call through it is a FunctionCallExpr on the value holding it (`h = &helper; h(5)`:
`to value h`), and the value's own address is
`the-lowered-tree-names-each-function-value-s-arm`'s. `wireCall`'s address is folded into it, and its
readers (validate, outer_reads, flatten_classes, and each codegen's `isWireAddressed`) move onto
it. Then its contract fields and `front` tests. Each target then emits by `to`, its name sets
removed, as a ticket of its own (filed in Queued, `depends_on` this one): about 90 reads on js, 100
on erlang and 130 on rust (scripts/codegen_reads.mjs).

## Done

- `src/call_to.js` `lowerCallAddresses`, run in `compileAst` after flattening (so a call a
  flattened class's member became is placed as an own one), writes `to` and `op` on every
  FunctionCallExpr and DotCallExpr: `self` (an own or inherited function; `class(args)` as
  `{ kind: 'self', name: 'class' }`, `$new`); `static` by an actor's declaration (a class
  constructed, a class or singleton called on), by an enclosing actor's bare name and `owner`, or
  another program's address (`wire`, `dep`: a dependency or a class reached through one
  constructed, a destructured member); `value` (a param, local, cell, function value, an
  instance; `$new` when typed `Actor`). A builtin's call (`__tick__`, a builtin type's
  constructor, `*List([])`'s `List[Anything]`) carries none. A call no rule places throws.
- `wireCall` is folded into `to`/`op` (src/wire.js): its address, `label`, `missing` and `doc`
  (not enumerable) on `to`; its op on `op`. Its readers moved onto them: validate, outer_reads,
  flatten_classes, and the codegens' wire-addressed tests, now one shared `isWireAddressed`
  (src/wire.js) in place of the copies in js, erlang and rust.
- `class(args)`: the parser's lowering, which renames it to the class's name, marks the callee
  `written: 'class'` so the pass knows it.
- Contract: `FunctionCallExpr.to/op`, `DotCallExpr.to/op` (src/tree_contract.js), shown by
  `printContract`; `__tests__/front/functions/call_to.test.js` (5 cases), `call_replies`'
  expectations showing `to`.
- The codegen places under this ticket moved to the per-target tickets (allowlist: js 94, erlang
  96, rust 121), as did `UNCONTRACTED`'s call-kind fields (to the js one). No codegen emits by
  `to` yet: that's those three tickets' work.

### Probed

Each shape compiled on js, erlang and rust, `main` (073bcb69b) beside the branch: generated code
byte-identical on all three, for each. The `to` the branch writes, unflattened and flattened alike:

| Shape | main | branch (each target) | `to` |
|---|---|---|---|
| own function `two(1)` | ok | ok, same output | self, op `~two` |
| inherited `@f()` in `Sub = Base ^ …` | ok | ok, same output | self, op `f` |
| `class(n + 1)` in `Box` | ok | ok, same output | self `class`, op `$new` |
| `Box(2)` | ok | ok, same output | static `Box`, op `$new` |
| `Counter.inc()`, a singleton | ok | ok, same output | static `Counter_singleton`, op `inc` |
| `@f()`, `helper(1)` in `In` inside `@W`'s instance body | ok | ok, same output | static `@f` in `W__pub`; static `helper` in the file |
| local lambda `g(2)` | ok | ok, same output | value `g` |
| `@get()` in a lambda in a class | ok | ok, same output | self, op `get` |
| `k(4)`, `k Actor` | ok | ok, same output | value `k`, op `$new` |
| `Svc.get()`, `Counter(1)` (`use :Counter`), `c.get()` | ok | ok, same output | static `./svc`; static `./svc:Counter` `$new`; value `c` |
| `get()`, `use :get = "./svc"` | ok | ok, same output | static `./svc`, op `get` |
| `c(2)`, `c *(Integer) -> (Integer)` | ok | ok, same output | value `c` |
| `Integer(3)`; `a = *List([])` | ok | ok, same output | none (builtins) |

Not probed: run-time replies (the generated code is unchanged, so they can't differ); a
`viaInstance` remote construction (`s.W()`), placed as value `s`, path `W`, `$new`, read off
the fields js already reads.

### Answered: the send-back of 2026-12-26 (2026-12-27, another station's claim released stale)

1. Rebased onto `main` (b5b9e4e76). `src/tree_contract.js`: `main`'s suffixed names kept, the
   branch's entries suffixed (`functions/call_to.front.test.js`); the test renamed to it.
2. `__tests__/codegen/decides_nothing_allowlist.json`: the places stand as it holds them after the
   rebase (none over, none under), unchanged.
3. The backslashes before backticks dropped in the branch's comment lines: src/call_to.js (2),
   src/wire.js (2), src/singleton_classes.js (1), __tests__/front/helpers.js (1).
4. An `&f` is no call; the Scope line says so. `call_to.front.test.js` gains `h = &helper; h(5)`:
   `h() to value h`.
5. `front` green (2368). Generated code after the rebase: the call shapes of `call_to.front.test.js`
   with the `&f` call, js, erlang and rust, byte-identical to `main`.

## Sent back from review (2026-12-26)

Generated code is byte-identical to its base (073bcb69b) on js, erlang and rust for every shape probed,
the ticket's 13 and 9 more (dependency members bound, replied, spread-held and destructured; a
construction; a member as an arg). Sent back for the rebase onto `main`, which has landed
`front-tests-are-named-front-test-js` (2cae53744) since:

| | `main` | branch rebased as it is |
|---|---|---|
| `src/tree_contract.js` | names `functions/call_replies.front.test.js` | conflicts: names `call_replies.test.js`, `call_to.test.js` |
| `__tests__/front/functions/call_to.test.js` | an unsuffixed test in `front/` runs on js, erlang, rust and browser, not in `front` | comes across unsuffixed: run four times, never by `front` |

1. Rebase onto `main`. Rename `__tests__/front/functions/call_to.test.js` to `call_to.front.test.js`; in
   `src/tree_contract.js`, keep `main`'s suffixed names and give the branch's new entries the suffix
   (`functions/call_to.front.test.js`).
2. Regenerate `__tests__/codegen/decides_nothing_allowlist.json` if the rebase moved its places
   (`anything-excludes-null-and-anything-admits-it`, 91a566d18, changed js, erlang and rust codegen).
3. Drop the backslashes before backticks in the branch's comments: `src/call_to.js`, `src/wire.js`,
   `src/singleton_classes.js`, `src/tree_contract.js`, `__tests__/front/helpers.js` (`` \`Integer(3)\` `` → `` `Integer(3)` ``).
4. Scope says the pass writes `to` on "every FunctionCallExpr, DotCallExpr and FnRef call"; Done covers
   the first two. Either a `FnRef` call takes a `to` (and a `front` case), or the Scope line says why none does.
5. Ready again with the full suite.
