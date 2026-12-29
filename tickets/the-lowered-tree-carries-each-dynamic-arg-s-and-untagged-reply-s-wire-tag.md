---
created: 2026-12-28
assigned: Chriss-Mac-mini
commit: https://github.com/cambistry/brevity-lang/compare/main...t/the-lowered-tree-carries-each-dynamic-arg-s-and-untagged-reply-s-wire-tag
---
# The lowered tree should carry each dynamic arg's and untagged reply's wire tag

Split from `the-lowered-tree-carries-each-arg-s-and-cell-s-wire-tag` (2026-12-28), which lowered
cells', params', tails', args', sets' and `$as` replies' tags (src/slot_tags.js).

Today (on `main`): these are the
rows of its table, and the copies it found, that are still decided in each codegen
(notes/codegen-decides-nothing-2026-12-22.md decision 1, table "4. A slot's wire tag"):

| Rule | js | erl | rs |
|---|---|---|---|
| An untagged reply tagged from its value | `genClass` (`_bvTyOf`), `delegatedTyLine` | `makeErlDispatchRet`, `lambdaValueReply`, `genLambdaHandlerInner` | none (`ty_re` left out) |
| An arg to an `Anything` or union param: a function reference by its signature, a Blob as `Blob`, an actor as `*` | none | `erlDynArgOf` | `rustDynArgOf`, `rustInstanceDynArg` |
| A Tuple in a dynamic slot keeps its layout | | | `handleTypedBind_Generic`, `genRustTypedBindBody` |
| A List function's call of a function value: its args' tags by `{ty}` | | `erlEachCall`, `erlCallArgTyped`'s fallback (`erlSlotTag`) | |
| A Tuple literal's entry types (`positional_types`, `named_types`) | `ObjectConstructor` (`slotText`) | | |
| An own call's lambda and tuple args, read off the value | | | `genRustFnCallExprBody` |
| A literal's type | `inferLiteralType` | its copy | its copy |

Which statement is a body's tail value, found in each codegen, is `a-body-s-trailing-statement-as-its-value-is-decided-once`'s.

## Work

Expect:

- Each carries its tag (or type) on the tree, as the split's fields do (src/tree_contract.js, a
  `front` test each); each codegen emits it by its one emitter (`jsTag`, `erlTag`, `rustTag`).
  `erlSlotTag` and js's `slotText` go.
- Where the targets differ (rust tags no untagged reply; only erlang and rust tag a dynamic arg),
  one answer, tested on every target.

## Tests

As the split's (notes/front-end-tests-2026-12-22.md): the rule in `front`, against the contract;
end-to-end tests narrowed to one rendering case per node kind and field value, per target.

## Decisions

- **An untagged reply** is tagged in the tree, every reply slot by its type (src/call_types.js
  `markForwardedReplies` and `replyFieldsOf` keep dynamic and tuple slots, lambdas' bodies
  included); a dynamic slot's tag is read off the reply (`re`), on every target. Erlang's
  value-guessed tags (`erlValuesTy`, `bv_values_ty_`) and rust's guard fallback (`bv_values_ty`)
  are gone: where no tag reaches codegen it throws. A reply forwarded whole from a lone
  `Anything`, or from a union of shapes, keeps the tags it came with (`fieldsOf`).
- **An arg to an `Anything` or union param** is held as the tree says: an own call's `argHeld`, an
  instance call's arg's `heldAs`, one of `fn` (an own function, by its type as a value), `lambda`
  (a function value written there, by its type), `Blob`, `actor`. js, erlang and rust emit it
  (`jsLambdaArg`, `erlHeldArg`, `rustHeldArg`). A function value written as such an arg went out
  as Text on js and rust (`main` too): it is now a function value with its signature on every
  target. No arg is a Tuple (notes/tuples-don-t-nest-2026-12-24.md): rust's three Tuple-arg
  sites throw.
- **A Tuple in an `Anything` slot** is lowered to a `TupleAsValue` node of the slot's type: the
  bind's value, or each branch's of an `if` (src/slot_tags.js `asValue`). Rust emits it as
  `bv_tuple_value`, js and erlang as the value. A name typed by its Tuple (`...t = …`) and a List
  of `Anything` aren't such slots.
- **A List function's call of its function** has its args' tags in the tree (`eachTags` on
  `OverExpr`, `ReduceExpr`, `SortByExpr`); `erlEachCall` reads them, and `erlCallArgTyped`'s
  type-guessing fallback throws.
- **A Tuple literal's entry types** on js were read by nothing: `positional_types` and
  `named_types` are null, and `slotText` is gone.
- **A literal's type** is one function, src/codegen/literal_type.js, for every target (js's copy
  lacked `PresenceCheck`); src/codegen/javascript/types.js held only it, and is gone.
- `erlSlotTag` keeps one caller: a reply's lone spread of a List (`return ...xs`), a form that
  should be refused; it goes with `a-reply-s-lone-list-spread-compiles-and-the-targets-disagree`.

## Done

- src/slot_tags.js: `argHeld`, `heldAs`, `eachTags`, `TupleAsValue`; src/tree_contract.js and the
  printer (`__tests__/front/helpers.js`) hold each, with a change case in
  `contract.front.test.js`.
- Tests: `__tests__/front/values/slot_tags.front.test.js` ("an arg held as what it is", "a tuple
  in an Anything slot", "a List function's call of its function", the lambda and forward cases);
  `__tests__/core_types/tuple_in_anything.test.js` (held, an `if`'s expression, a body's last
  line, on every target); `__tests__/values/values_describe_themselves.test.js` (a function value
  written as an arg: positional, named, an instance's; one capturing, called back through `as`).
- Over the test corpus, compiled on every target: the same 6,943 compile errors as `main`, and
  generated code changed only where a row's rule moved.
- Filed: `a-file-level-instance-made-by-a-function-types-its-calls-anything` (To Do; the typer gap
  behind `fieldsOf`'s lone-`Anything` exclusion), `rust-a-destructure-rebinding-a-name-is-an-internal-error`
  and `a-reply-s-lone-list-spread-compiles-and-the-targets-disagree` (Exterminate),
  `a-tuple-bound-to-a-union-name-is-refused-only-as-it-runs` (Inbox).
- Left as they are, each a tag read off a value at run time, not a codegen's choice: js
  `_wireOwnTy` and `BvObject.splatTy`, rust `bv_splat_values_ty`, for a spread of a Tuple.

### Probed

Each shape built and sent its message (a scratch `main` worktree beside the branch); replies with
their `ty`. "=" is the reply js gives on the branch.

| Shape | js main | js branch | erlang main | erlang branch | rust main | rust branch |
|---|---|---|---|---|---|---|
| own call, `&double` to `Anything` | fn sig | = | = | = | = | = |
| own call, a Blob, positional and named | `Blob` | = | = | = | = | = |
| own call, an instance to `Anything` | `:~B` | = | = | = | = | = |
| own call, a lambda to `Anything`, positional | Text (escaped) | fn sig | fn sig | = | Text (escaped) | fn sig |
| own call, a lambda to `k: Anything` | fn sig | = | = | = | = | = |
| instance call, `&double`, a Blob | fn sig, `Blob` | = | = | = | = | = |
| instance call, a lambda to `Anything` | Text (escaped) | fn sig | Text (escaped) | fn sig | Text (escaped) | fn sig |
| a capturing lambda to `Anything`, replied; called back through `as` | Text (escaped); error | fn sig; `7` | fn sig; `7` | = | Text (escaped); `7` | fn sig; `7` |
| a class's call to the file's `take`, `&double` (send-back) | error | = (filed) | fn sig | = | fn sig | fn sig |
| a class's call to the file's `take`, a lambda, positional and named | Text (escaped) | fn sig | fn sig | = | Text (escaped) | fn sig |
| a class's call to the file's `take`, a Blob | `Blob` | = | = | = | = | = |
| forward of `both(a)`, `a Anything` | `['Text','Integer']` | = | = | = | = | = |
| lambda value replying `a Anything` | `Integer` | = | = | = | = | = |
| guard and tail of `a Anything` | `Text`, `Integer` | = | = | = | = | = |
| instance call replying `Anything` | `Float` | = | = | = | = | = |
| `over` of `List[Anything]`; with index; `reduce`; `sort by` | List tags, `Integer` | = | = | = | = | = |
| Tuple literal reply | `['Integer',{k:'Text'}]` | = | = | = | = | = |
| own call, a lambda to a function param | `Integer` | = | = | = | = | = |
| `...t` bound to `x Anything`, replied | its shape | = | = | = | = | = |
| `x Anything = if (c) (1, k: "b") else 3`; a body's last line | its shape; `Integer`, `Text` | = | = | = | = | = |
| `return ...xs`, `xs List[Integer]` | error | = | error | = | `[1,2]` | = (filed) |
| `x Integer \| Text = if (c) (2, k: "c") …` | refused at `as` | = | = | = | "got List" | = (filed) |

Not probed: an inherited (`base`) call's arg; a deferred path.

## Sent back from review (2026-12-28)

A regression on rust. In a class's function, a call out to a file-level function, with an own
function given to its `Anything` param:

```brevity
take = (v Anything, k: Anything) -> v
double = (n Integer) -> n * 2
B = () -> *{
  @fnOut = { return take(&double, k: 0) }
  @lamOut = { return take((n Integer) -> n, k: 0) }
}
```

| Shape | Target | `main` | Branch |
|---|---|---|---|
| `@fnOut` | rust | `ty: ['%f', …]` | `re: '\\#<:~B:1:~double>', ty: 'Text'` (regression) |
| `@fnOut` | erlang | fn signature | fn signature |
| `@fnOut` | js | error | error (gap) |
| `@lamOut` | js and rust | Text | Text (gap; erlang right) |

Cause: `argHeld` is set only when the callee is in the calling actor's own functions
(`ownFns(actor)` in src/slot_tags.js). A call sent out to an enclosing actor's function
(`to.owner`) gets none, and rust's removed `rustDynArgOf` read it from the param's type.

Also seen, the same on both: `&double` given from inside `B` has the address
`#<:~B:1:~double>`, which may be wrong for a file-level function. That's the user's to confirm.

Before readying again:
1. In `slot_tags.js`, find a call's declaration in the actor it's sent to (`to.owner`), not only
   the calling actor, and resolve a `FnRef` arg against the actor whose function it names.
2. A runtime test, on every target, of a class's outward call given `&double`, a lambda and a
   Blob.
3. js's error on `@fnOut`: fix it, or file it if it isn't this rule.
4. Add the rows to the `### Probed` table.

## Answered (2026-12-28)

1. src/slot_tags.js: a call sent to an enclosing actor (`to.owner`) finds its declaration in that
   actor, and a `FnRef` arg resolves to the function the calling actor reaches by that name, its
   own or the innermost enclosing actor's (`fnReach`, src/outer_reads.js `enclosingChain`). js's
   outward call holds its function-value args as the tree says (`jsLambdaArg`, `jsHeldBag`).
2. Tests: a class's outward calls, a lambda positional and named and a Blob, on every target
   (`__tests__/values/values_describe_themselves.test.js`), and its `argHeld` in `front`
   (`values/slot_tags.front.test.js`).
3. js's error on `@fnOut` isn't this rule: an enclosing actor's function as a value from a class
   has no value on js, bound to a local too (`f = &double`), and erlang and rust address it as the
   class's (`#<:~B:1:~double>`), so a call of it back fails on every target. On `main` too. Filed:
   `an-enclosing-actor-s-function-as-a-value-in-a-class-is-addressed-as-the-class-s`
   (Exterminate). `&double` there is out of the runtime test until that lands: it would assert
   the wrong address.
4. The rows are in the `### Probed` table.

## Sent back from review (2026-12-28, second)

The first send-back's points are done. Three regressions, none in the `### Probed` table.

**1. erlang and rust: `&double` to an inherited function's `Anything` param goes out as Text.**

```brevity
double = (n Integer) -> n * 2
Box = () -> *{ @put = (x Anything) -> x }
Sub = Box ^ *{ @z = 1 }
@go = { b = Sub(); return b.put(&double) }
```

| Target | `main` | Branch |
|---|---|---|
| js | fn signature | fn signature |
| erlang, rust | fn signature | `re: '\\#<:~double>', ty: 'Text'` |

The same for a named arg, a public class, and two levels of inheritance. Called back through `as`,
erlang gave `8`; it now sends a stray `$as` and never replies. Cause: `heldAs` (src/slot_tags.js)
finds the function among the class's own only (`ast.actors`' `functions`); the lookups removed from
the erlang and rust codegens read the class with its inherited functions merged in (`actorInfo`'s
`mergedActor`).

**2. erlang: a guard that forwards a call's reply loses its `ty`.**

```brevity
both = (x Anything) -> { return x, k: x }
@go = (a Anything) -> { if (a == 1) { return both(a) }; return 7 }
```

| Target | `main` | Branch |
|---|---|---|
| erlang | `re: [1, { k: 1 }], ty: ['Integer', { k: 'Integer' }]` | `re: [1, { k: 1 }]`, no `ty` |
| js, rust | the same as erlang's | the same |

Also for two positionals, names only, and an `else` branch. Cause: `genTyBody`
(src/codegen/erlang/statements.js) drops `reply` when it goes on to `forwardFields`, and
`makeErlDispatchRet`'s forwarded branch gives it none.

**3. js and erlang: a reply forwarded after a guard.**

```brevity
@go = (a Anything) -> { if (a == 2) { return 7 }; return both(a) }
```

| Target | `main` | Branch |
|---|---|---|
| js | right | `ex: { go: 'error' }` |
| erlang | right `re`, no `ty` | compile error: `internal: a reply of '@go' reached erlang codegen with no tag` |
| rust | right | right |

Cause on js: `genFnMethod` (src/codegen/javascript/classes.js) calls `forwardTag` again for
`pathTag` after the SSA scope is restored, so it names `asraw1_r` where the local is
`asraw1_r__1`; `fnTy` holds the right code already. On erlang, 2's cause.

Gaps, the same on `main`:

| Shape | Wrong on |
|---|---|
| a lambda to an inherited `@put` | js, erlang, rust: Text |
| a lambda to an inherited private function, called inside the subclass | js, rust: Text |
| `&dbl` to an inherited private function, called inside the subclass | rust: Text |
| `take(&f)`, `f` a local lambda | js, rust: Text |
| a cell-writing lambda as a named arg, called back through `as` | erlang: error |
| a capturing lambda given from a class to the file's `take`, called back there | erlang: error (named arg: a stray `$as` on `main`) |

Before readying again:
1. Find a call's function through inheritance, for `heldAs` and for `argHeld`. The first three
   gaps go with it.
2. Give erlang's forwarded tags the reply they're read off, in a guard and after one.
3. js's `pathTag` in `genFnMethod`: use `fnTy`.
4. Runtime tests on every target for the three shapes above, and their rows in the `### Probed`
   table.
5. Fix or file the last three gaps, and name the tickets here.

Not checked in this review: the deferred path, overloaded functions, a call to another file.

## Answered (2026-12-28, second)

1. **A call's function is found through inheritance** (src/slot_tags.js `ownFns`): a class's own
   functions over those `resolveSuperclassChain` gives it, for `argHeld` and for `heldAs`, and in
   `fnReach`. That also fixes the review's first three gaps, the same on `main`: a lambda to an
   inherited `@put`, and a lambda or `&dbl` to an inherited private function called inside the
   subclass.
2. **Erlang tags a forwarded reply as it came.** In a guard, its `else`, and after one, a forwarded
   call's reply is tagged by its slots' static tags where they have them. Where a slot's tag is its
   value's (an `Anything`), erlang reads the tag off the call's reply (`bv_splat_reply_`), as `main`
   did, in `makeErlDispatchRet` and `makeFinalRet`. `@a1`'s `ty`, which `main` dropped, is there.
3. **JS's `genFnMethod`** reads the forwarded reply's `pathTag` in the body's SSA scope, before
   it's restored.
4. **Tests:**
   - `__tests__/values/values_describe_themselves.test.js`: a function to an inherited function, its
     own or a lambda, a level up or two, named; inside the class; a local's reference, called back.
   - `__tests__/functions/forwarded_reply.test.js`: a call of `Anything` values forwarded from a
     guard, its `else`, and after it.
   - `__tests__/front/values/slot_tags.front.test.js`: inherited, inside a class, a local's
     reference. Both new cases fail on the code before this rework.
5. **The last three gaps:**
   - `take(&f)`, `f` a local lambda: fixed. A reference to a local function is held as a function
     value (`lambda`) at its own address. JS wraps it as it wraps an inline lambda (`asLambda`), so
     it goes out as a function on every target, and calls back on JS, where `main` errors.
   - A cell-writing lambda as a named arg called back through `as`, and a capturing lambda given from
     a class to the file's `take`: the branch already replies on erlang, where `main` posts a stray
     `$as` (`@wn!`, `@clN` in the table).
6. **Found on the way, fixed:** on JS, `a == 2` with `a` an `Anything` holding a non-number threw
   (`BigInt('x')`), on `main` too. Equality on a non-number compares by value (`_bv_eq`), as erlang
   and rust do (`__tests__/operators/equality.test.js`). The guard test's `afterGuard('x')` met it.
7. `__tests__/syntax/mutation.test.js` takes the clause-list equivalence
   `a-body-s-trailing-statement-as-its-value-is-decided-once` added (the same line), for the same
   shifted sample.

### Probed (second rework)

On main (cbb4f96b7) and the branch, by actor and messages:

| Shape | main js | main erlang | main rust | branch js | branch erlang | branch rust |
|---|---|---|---|---|---|---|
| `b.put(&double)` to an inherited `@put` (also named, two levels) | fn | fn | fn | fn | fn | fn |
| `b.put((n Integer) -> n + 1)`, inherited | Text | Text | Text | fn | fn | fn |
| `keep(&dbl)` inside the subclass, inherited `keep` | fn | fn | Text | fn | fn | fn |
| `keep((n Integer) -> n + 1)` inside the subclass | Text | fn | Text | fn | fn | fn |
| guard forwarding `both(a)` (also two positionals, names only, `else`) | right | right | right | right | right | right |
| after a guard, `return both(a)` | right | `re` right, no `ty` | right | right | right | right |
| after a guard, given a Text | error (`==`) | right, no `ty` | right | right | right | right |
| `take(&f)`, `f` a local lambda | Text | fn | Text | fn | fn | fn |
| `call(&f, 4)`, called back through `as` | error | 5 | 5 | 5 | 5 | 5 |
| `@wn!`: a cell-writing lambda, named, called back through `as` | error | stray `$as` | 3 | 3 | 3 | 3 |
| `@clN`: a capturing lambda from a class to the file's, named, called back | error | stray `$as` | 7 | 7 | 7 | 7 |

"fn" is the function signature `["%f",{"args":["Integer"],"re":["Integer"],"writes":false}]`.
Not probed: the deferred path, overloaded functions, a call to another file.

## Sent back from review (2026-12-28, third)

The second send-back's three regressions are fixed on every target, and so are inheritance and
local references. One regression is left, on erlang, which the last review missed too.

**1. erlang: a local lambda that forwards a call with an `Anything` slot fails.** No guard needed:

```brevity
both = (x Anything) -> { return x, k: x }
@go = (a Anything) -> { l = (b Anything) -> { return both(b) }; return l(a) }
```

| Target | `main` | Branch |
|---|---|---|
| erlang | `re: [3, { k: 3 }], ty: ['Integer', { k: 'Integer' }]` | `ex: { go: 'error' }` |
| js, rust | right | right |

The same after a guard (`if (b == 1) { return both("one") }; return both(b)`), in a class's
function, and for two positionals (`return x, x`) or names only (`return a: x, b: x`). One value,
or statically typed slots, forwards right. Cause: `genLambdaHandlerInner`
(src/codegen/erlang/program.js) didn't get the fix `makeFinalRet` got: it emits
`{ok, ReF_, [bv_ty_of(lists:nth(1, ReF_), []), …]}` where the forwarded reply is held as its pair,
not a list.

**2. Answer 5 (second) is only partly so.** The two erlang shapes reply when the file's function
calls the lambda back. Called back where they were reported, they fail, as on `main`; js and rust
reply `5` to each:

```brevity
take = (v Anything) -> v
takeN = (v: Anything) -> v
C = () -> *{ @x = {
  g = take((k Integer) -> k + 1)
  h = g as (Integer) -> (Integer)
  return h(4)
} }
@go = {
  m *Integer = 1
  g = takeN(v: (k Integer) -> { m <- m + k; return m })
  h = g as (Integer) -> (Integer)
  return h(4)
}
```

The first captures nothing; capturing, or given to the class's own function, it fails the same way.
The second is right given as a positional arg.

**3. js equality, outside the ticket, is half done.** Still throwing on js, as on `main`; right on
erlang and rust:

| Shape | Value |
|---|---|
| `a == 2.5`, `a Anything` | Text, Boolean, Blob |
| `a == 2`, `a Integer \| Text` | Text |
| `a == 2`, `a Integer \| null` | null |

**4. A function param**, `f (Integer) -> (Integer)`:

| Shape | `main` | Branch |
|---|---|---|
| `via = (f (Integer) -> (Integer)) -> take(&f)`, given `&double` | rust: Text | the same |
| `(f …) -> call(&f, 4)`, given a lambda (`call` as in the second `### Probed`) | js: error | the same |
| `run = (f (Anything) -> (Anything, k: Anything), a Anything) -> { return f(a) }`, given a lambda replying `both(b)` after a guard | wrong on every target; rust's `re` right, `ty` a List's | rust's `re` nested in one more list: `[[3, { k: 3 }]]` |

Before readying again:
1. Erlang's lambda replies tag a forwarded call's reply as a handler's do, on every reply path in
   `genLambdaHandlerInner`.
2. Runtime tests on every target of a lambda's forward: with no guard, after one, and in a class's
   function; their rows in `### Probed`.
3. Correct answer 5, and fix or file the two erlang callbacks in 2.
4. Finish js equality here, or file what's left (Exterminate).
5. Find why rust's reply through a function param changed, and fix or file the shapes in 4.

Not checked in this review: the deferred path, overloaded functions, a call to another file.

## Answered (2026-12-28, third)

1. **Erlang's lambda replies tag a forwarded call's reply as a handler's do** (src/codegen/erlang/program.js
   `lambdaRet`, in `genLambdaHandlerInner`): on the guard chain's fall-through, a `Reply`, and a
   `Return`, a call's reply forwarded whole with no static tag goes out as it came
   (`forwardedRet`, `bv_splat_reply_`), as `makeFinalRet` does for a handler.
2. **Tests,** on every target (`__tests__/functions/forwarded_reply.test.js`): a lambda local
   forwarding a call of `Anything` values with no guard, past one, from one, two positionals, names
   only, and in a class's function.
3. **Answer 5, corrected.** The second answer's two erlang rows were right only where the file's
   function called the lambda back. Where the review put them:
   - **A cell-writing lambda given as a named arg** (`takeN(v: (k Integer) -> { m <- m + k; … })`):
     fixed. Erlang gave a named arg's lambda as an inline fun, where a positional one goes as its
     address (src/codegen/erlang/expressions.js, the same `valueCode` for both); the callback then
     sent to a fun. Tested in `__tests__/values/values_describe_themselves.test.js`, capturing a
     cell and not.
   - **A lambda from a class, held as `Anything` and called back through `as`**: still fails on
     erlang, as on `main`, whether given to the file's function or the class's own, capturing or
     not. Filed: `erlang-a-class-s-lambda-held-as-anything-fails-its-as` (Exterminate).
4. **JS equality:** filed, `equality-of-a-dynamic-value-and-a-number-throws-on-js-and-erlang`
   (Exterminate). Erlang throws on the `Anything` rows too (`a == 2.5` given a Text, a Boolean or a
   Blob; `a != 2.5`), which the review had right on erlang; which comparison an `==` makes is the
   front end's to decide, beyond this ticket.
5. **A function param's reply** (the review's 4):
   - **Why rust's changed:** the branch holds a lambda given to a param of a function type with a
     dynamic reply as a function value (`bv_dyn`), and tags a forward by its slots. Neither was the
     fault: rust replied `f(a)` as one value, the whole reply wrapped in it, on `main` too; `main`
     only looked right because its caller retagged the reply by its values (a List's tag).
   - **Fixed in the front end** (src/as_check.js): a call through a function value whose type
     replies several values (or named ones) forwards its whole reply, as an own function's call
     does (`ownForward`); and a lambda given as a call's arg is a function of its own, as one bound
     to a name is, so its reply of one such call forwards too. A List function's lambda still gives
     one value. `run(…)` given a lambda forwarding `both(b)`, with or without a guard, now replies
     `[3, { k: 3 }]`, tagged, on every target, where `main` errs on js, replies `one` for the
     guard's path on js and erlang, and tags a List on rust.
   - **`take(&f)`, `f` a function param, and `call(&f, 4)` given a lambda,** each the same on
     `main`: fixed. A reference to a name holding a function value is held as that value
     (src/slot_tags.js `heldAsOf`, `reaches: 'value'`), so rust sends it as a function, not a Text;
     JS gives a function value back as it is (`jsLambdaArg`) and wraps only an address.
   - Tests: `__tests__/functions/forwarded_reply.test.js` (`runPlain`, `runGuard`),
     `__tests__/values/values_describe_themselves.test.js` (`viaParam`, `callParam`), and front
     cases in `__tests__/front/functions/forwarded_reply.front.test.js` and
     `__tests__/front/values/slot_tags.front.test.js`.

### Probed (third rework)

On main (cbb4f96b7) and the branch, by actor and messages:

| Shape | main js | main erlang | main rust | branch js | branch erlang | branch rust |
|---|---|---|---|---|---|---|
| lambda local `return both(b)`, `go(3)` (the second rework: erlang `ex: error`) | right | right | right | right | right | right |
| the same after a guard, both paths | right | right | right | right | right | right |
| two positionals; names only | right | right | right | right | right | right |
| in a class's function | right | right | right | right | right | right |
| named arg, cell-writing lambda, through `as` | `5` | error | `5` | `5` | `5` | `5` |
| class lambda to the file's `take`, through `as` (also capturing, or the class's own) | error | error | `5` | `5` | error (filed) | `5` |
| `run(lambda forwarding both(b))`, `3` | error | right | `re` right, `ty` a List | right | right | right |
| the same, from a guard, `1` | `one` | `one` | `re` right, `ty` a List | `["one", {k: "one"}]` | same | same |
| `via = (f …) -> take(&f)`, given `&double` | fn | fn | Text | fn | fn | fn |
| `callVia = (f …) -> call(&f, 4)`, given a lambda | error | `5` | `5` | `5` | `5` | `5` |
| `a == 2.5`, `a Anything`, a Text | error | error | `false` | error (filed) | error | `false` |

"right" is `re: [3, { k: 3 }], ty: ['Integer', { k: 'Integer' }]` (or its Text twin). Not probed:
the deferred path, overloaded functions, a call to another file.

## Sent back from review (2026-12-28, fourth)

The third send-back's points are fixed or filed. No regression on js or erlang; three on rust, all
of the third rework's new rule (a lambda given as an arg forwards its call's whole reply), which
reaches only `{ return f(b) }`.

```brevity
take = (v Anything) -> v
st = (x Integer) -> { return x, k: x }
run = (f (Integer) -> (Integer, k: Integer), a Integer) -> { return f(a) }
C = () -> *{ @p = (a Integer) -> { return a, k: a } }
```

**1. Regressions, rust** (confirmed with fresh builds), `c = C()`:

| Shape | `main` | Branch |
|---|---|---|
| `g = take((x Integer) -> st(x)); h = g as (Integer) -> (Integer, k: Integer); return h(3)` | `[3, { k: 3 }]` | `[[3, { k: 3 }]]` |
| `return run((b Integer) -> { c.p(b) }, 3)` | `[3, { k: 3 }]` | `ex: { go: 'error' }` |
| `l = (b Integer) -> c.p(b); return run(&l, 3)` | `[3, { k: 3 }]` | `ex: { go: 'error' }` |

**2. The rule by form,** on the branch ("right" is `[3, { k: 3 }]`, tagged):

| Shape | js | erlang | rust |
|---|---|---|---|
| `run((b Integer) -> { return st(b) }, 3)` | right | right | right |
| `run((b Integer) -> st(b), 3)`; `{ st(b) }` | right | error | `[[3, { k: 3 }]]` |
| `run((b Integer) -> { return c.p(b) }, 3)` | right | right | right |
| `run((b Integer) -> c.p(b), 3)` | `3`, `k` lost | error | error |
| `run((b Integer) -> { c.p(b) }, 3)` | error | right | error |
| `l = (b Integer) -> st(b); run(&l, 3)` | right | error | `[[3, { k: 3 }]]` |
| `l = (b Integer) -> { return st(b) }; run(&l, 3)` | `3`, `k` lost | right | `[[3, { k: 3 }]]` |

The same short forms given to a constructor, and nested in one another, on erlang and rust.

Cause: the tree. `{ return st(b) }` given inline is lowered to a bind and a forward
(`Return[...asraw_r]`, `forwardFields`); `-> st(b)` and `-> c.p(b)` keep the call as the lambda's
`expr`, `{ c.p(b) }` as its `ImplicitReturn`, and `l = … { return st(b) }` as a `Return` of the bare
call. Each target then chooses what that replies.

**3. Gaps, the same on `main`:**

| Shape | Wrong on |
|---|---|
| `l = (b Anything) -> { return both(b) }; return l(&one)` (`both` replies `x, k: x`) | erlang, rust: Text |
| `run1 = (f (Integer) -> (Integer), a Integer) -> { return f(a) }`, given `(x Integer) -> st(x)`: more values than the slot's type, not refused | js: `3`; erlang, rust: error |
| `rg = (f (Integer) -> (Integer, k: Integer), c Boolean) -> { if (c) f(1) else f(2) }`, or `f(1)` returned from a guard | rust: `An if block can't hold a Return statement` |

Before readying again:
1. Lower a lambda whose value is one call replying several values, or named ones, to the one
   forwarded reply, however it's written: `-> f(b)`, `{ f(b) }`, `{ return f(b) }`; inline or bound
   to a name; an own call, an instance's, or a function value's. A List function's lambda still
   gives one value.
2. Runtime tests of those forms on every target, and their rows in `### Probed`.
3. The three gaps in 3: checked for tickets, and filed (Exterminate) where there's none.

Hold the ticket to that: anything else found is filed, not fixed here.

Not checked in this review: the deferred path, overloaded functions, a call to another file.

## Answered (2026-12-29, fourth)

Rebased onto `main` 65bd5e8d3, the spread ticket landed (the branch squashed to one commit for it).
Its conflicts, each keeping both sides: erlang's guard replies (`makeErlDispatchRet`) take `main`'s
hoisted named pairs and its positional-and-named branch, tagged from the tree as the branch tags
every reply; `erlEachCall` takes the List function's node, its `eachTags` and `main`'s `unused`;
js's forward tag (`forwardTag`) is left out where it's null, as `main` leaves the empty reply's;
`ownForward`'s function-value case is `main`'s, the spread rule's. `OverExpr`'s `unused` and
`eachTags` are one contract entry and one printer line.

1. **A lambda forwarding a call's several values by `...`,** however it's written (`-> ...f(b)`,
   `{ ...f(b) }`, `{ return ...f(b) }`; inline or bound to a name; an own call, an instance's, a
   function value's), lowers to one tree: the call bound (`asraw_r`) and its spread replied. The
   bare forms are the spread ticket's refusal ("gives several values, standing alone as the reply").
   Two gaps closed on the way:
   - **A lambda bound to a name and given by `&l` to a call** (`run(&l, 3)`, `run(f: &l, …)`,
     `r.run(&l, 3)`) was taken for a function in a List function's slot, which gives one value
     (src/as_check.js `lowerList`): its forward wasn't lowered, and erlang and rust refused it. A
     `&name` given as a call's arg goes to a function param, and stays a function of its own;
     `List.map(xs, &l)` still gives one value each.
   - **Rust, a local lambda given a function and forwarding its call** (`m = (g …) -> { return ...g(3) }`,
     `m(&st)`, `m(&l)`, `m((b Integer) -> { return ...st(b) })`) replied `re: []`: the inliner read
     one value of the call, and inlined only a lambda whose value is one expression. A Tuple bind of
     an own function's call holds its whole reply; a lambda of statements is called through its
     value (src/codegen/rust/statements.js, `isActorFnCall`, `wholeFnValueReply`).
   The third rework's implicit forward (`{ return f(b) }` given as an arg) is gone with the spread
   rule: written so, it's refused.
2. **Tests,** on every target: `__tests__/functions/forwarded_reply.test.js`, "a lambda forwarding a
   call's several values by '...'" (each form above, held as `Anything` through `as`, given by
   name, to an instance, to a local lambda, and to a map), and the branch's earlier forwards there
   spelled with `...`.
3. **The send-back's three gaps:**
   - a function value forwarded through a lambda's `Anything` slots (`l(&one)`): Text on erlang and
     rust, on `main` too. Filed: `erlang-and-rust-a-function-value-forwarded-through-a-lambda-s-anything-slots-is-text`
     (Exterminate).
   - a lambda giving more values than its param's type: refused now, by the spread rule
     (`'(Integer) ~> (Integer, k: Integer)' is not assignable to '(Integer) -> (Integer)'`).
   - rust, a function param's forward from an `if` or a guard: refused at codegen, on `main` too.
     Filed: `rust-a-function-param-s-forward-from-an-if-or-a-guard-is-refused` (Exterminate).

### Probed (fourth rework)

On `main` 65bd5e8d3 and the branch, by actor and messages. "right" is
`re: [3, { k: 3 }], ty: ['Integer', { k: 'Integer' }]`; "no tag" is erlang's or rust's compile
error `internal: a reply slot reached … codegen with no tag` (on `main`, `run`'s own `return ...f(a)`).

| Shape (given to `run = (f …) -> { return ...f(a) }` unless said) | main js | main erlang | main rust | branch js | branch erlang | branch rust |
|---|---|---|---|---|---|---|
| inline `-> { return ...st(b) }`, `-> ...st(b)`, `-> { ...st(b) }` | `3` | no tag | no tag | right | right | right |
| inline, an instance's `c.p(b)`, each form | right | no tag | no tag | right | right | right |
| bound `l = (b) -> ...st(b)`, `{ return ...st(b) }`, `{ ...st(b) }`; `run(&l, 3)` | `3` | no tag | no tag | right | right | right |
| bound, an instance's; `run(&l, 3)` | right | no tag | no tag | right | right | right |
| `take((x) -> ...st(x))` held as `Anything`, `as`, called | error | no tag | no tag | right | right | right |
| `runN(f: &l, a: 3)`; `r.run(&l, 3)` on an instance | `3` | no tag | no tag | right | right | right |
| `List.map(xs, &l)` | `[2, 3]` | = | = | = | = | = |
| `m = (g …) -> { return ...g(3) }`: `m(&st)`, `m(&l)`, `m((b) -> { return ...st(b) })` | `3` or `4` | no tag | no tag | right | right | right |
| `m = (g (Integer) -> (Integer)) -> { x Integer = g(3); return x + 1 }`, given a lambda of statements | `7` | no tag | no tag | `7` | `7` | `7` |
| the bare forms (`-> st(b)`, `{ st(b) }`, `{ return st(b) }`, bound, an instance's) | refused | = | = | = | = | = |
| `l(&one)` through `both`'s `Anything` slots | fn sig | Text | Text | fn sig | Text (filed) | Text (filed) |
| `rg`: `return ...if (c) f(1) else f(2)`; from a guard | right | right | refused | right | right | refused (filed) |

Not probed: the deferred path, overloaded functions, a call to another file.

## Sent back from review (2026-12-29)

The fourth send-back's forms are right on every target at handler level. In a class's function,
one hangs on erlang: a lambda forwarding several values, given to the file's function and called
back there. `main` compiles none of these forms (erlang and rust: `internal: a reply slot reached …
codegen with no tag`), so it isn't a regression; it's the rule's gap in another place.

```brevity
st = (x Integer) -> { return x, k: x }
run = (f (Integer) -> (Integer, k: Integer), a Integer) -> { return ...f(a) }
K = () -> *{
  @inline = { return ...run((b Integer) -> ...st(b), 3) }
  @bound = {
    l = (b Integer) -> ...st(b)
    return ...run(&l, 3)
  }
  @guarded = {
    l = (b Integer) -> {
      if (b == 0) { return 0, k: 0 }
      return ...st(b)
    }
    return ...run(&l, 3)
  }
}
@go = { k = K(); return ...k.inline() }
```

| Shape, in a class's function | `main` | Branch js | Branch erlang | Branch rust |
|---|---|---|---|---|
| `@inline`, `@bound`, `@guarded`, given to the file's `run` | "no tag" (erlang, rust) | right | hangs (no reply in 60 s) | right |
| the same lambda called in the class's function itself (`return ...l(3)`) | "no tag" | right | right | right |
| a one-value lambda given to the file's `run1`, inline or bound | right | right | right | right |
| `run(&st, 3)` | errors | error | error | `re: []` (filed: `an-enclosing-actor-s-function-as-a-value-in-a-class-is-addressed-as-the-class-s`) |

"right" is `re: [3, { k: 3 }], ty: ['Integer', { k: 'Integer' }]`. Also right on every target: a
guard in a bound lambda, a capturing lambda, a lambda given both to `List.map` and to `run1`, a
named arg, a local lambda given a lambda that captures.

Before readying again:
1. Erlang: a lambda given from a class's function to the file's function, forwarding several
   values, replies when called back there: inline or bound, an own call or an instance's, past a
   guard.
2. A runtime test of those on every target, and their rows in the `### Probed` table.
3. Probe each form in a class's function before readying.

Not checked in this review: the deferred path, overloaded functions, a call to another file.

## Answered (2026-12-29)

1. **The hang wasn't the forward's.** A one-value lambda hangs the same way on `main` (65bd5e8d3):
   `run1((b Integer) -> one(b), 3)` from a class's function, `one` the file's. The file's actor,
   calling the lambda back in the class (`bv_rooted_send_`), waits in `bv_up_await_`, which answered
   a call of its function only by root path; the lambda's call of `st` (or `one`) came by its op
   (`outer_self_send`), so neither replied. The wait answers any call of one of its functions
   (src/codegen/erlang/preambles.js `bv_up_await_`), as the class's own wait does. With the class's
   own function or an instance's in the lambda, the forms replied on every target already.
2. **Test,** on every target: `__tests__/classes/lambda_to_outer_function.test.js`, "a class's lambda
   called back by its file's function, calling back out": one value from the file's function;
   several forwarded, inline, bound, past a guard; the class's own call and an instance's.
3. **Each form probed in a class's function** (the table below).

### Probed (class's function)

On `main` 65bd5e8d3 and the branch, by actor and messages; each from `@go = { k = K(); return ...k.<fn>() }`.
"right" is `re: [3, { k: 3 }], ty: ['Integer', { k: 'Integer' }]`; "no tag" is erlang's and rust's
compile error on `main` (`run`'s `return ...f(a)`).

| In a class's function, given to the file's `run` | main js | main erlang | main rust | branch js | branch erlang | branch rust |
|---|---|---|---|---|---|---|
| inline `-> ...st(b)`; bound `{ return ...st(b) }`; bound, past a guard | `3` | no tag | no tag | right | right | right |
| the class's own `-> ...pk(b)`, inline and bound, past a guard | `3` | no tag | no tag | right | right | right |
| an instance's `-> ...c.p(b)`, `{ ...c.p(b) }` | right | no tag | no tag | right | right | right |
| the lambda called in the class's function itself | right | no tag | no tag | right | right | right |
| one value: `run1((b) -> one(b), 3)`, calling the file back | `4` | hangs | `4` | `4` | `4` | `4` |
| one value: `run1((b) -> b + 1, 3)`, inline and bound | `4` | `4` | `4` | `4` | `4` | `4` |
| a capturing lambda; a lambda given to `List.map` and to `run1`; a named arg | right | no tag | no tag | right | right | right |
| `run(&st, 3)` | error | error | error | error | error | `re: []` (filed: `an-enclosing-actor-s-function-as-a-value-in-a-class-is-addressed-as-the-class-s`) |

Not probed: the deferred path, overloaded functions, a call to another file.
