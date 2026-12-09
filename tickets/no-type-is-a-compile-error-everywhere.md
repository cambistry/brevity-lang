---
created: 2026-12-08
commit: https://github.com/cambistry/brevity-lang/compare/main...t/no-type-is-a-compile-error-everywhere
---
# No type is a compile error everywhere

Step 5, the last, of `investigate-every-name-is-typed`'s sequence (its Decision, 2026-12-08).

Every name has a static type; where none is found it's a compile error, so "unknown" is never a
state a pass meets, and the fallbacks go:

- js `genTyBody` (src/codegen/javascript/expressions.js): one slot of unknown type drops the
  reply's whole `ty`.
- rust `rustType` (src/codegen/rust/types.js): an unknown type is `Value`; `convertFromValue`
  gives `""`, `0.0`, `false` for a value not of the type unless `strictConvert`.
- validate: `checkAnnotationValue`, `checkAnnotationCovers`, the rebind check and `canJudgeEnc`
  skip a value of unknown type.
- erlang: not surveyed by the investigation. List its fallbacks first, before the code.

`Anything` is not "no type" (the user, 2026-12-08): it's a written type, the union of every type,
and stays, as a parent class's slot takes a child's instance. Rust's `Value` is what an
`Anything` is. A `ty` field reports a value's real type, never `Anything`.

## From review of `a-destructure-s-names-take-their-reply-slots-types` (2026-12-08)

- A destructure's item types are set after the body checks run (`destructureSlots`,
  src/validate.js), so `t Text = x` of a destructured `x` isn't checked: with the checks'
  unknown-type skip gone, type the items before the checks.
- `returnShapes` (src/return_shapes.js) writes `'Anything'` for a slot it can't type, and
  `destructureSlots`'s `oneShape` refuses any `Anything` slot to tell them apart. Drop the
  fallback and that refusal together: a written `Anything` slot destructures.

## Done

- **Every reply's value is typed** (src/validate.js, `markCallValues` with `check`, after binds
  are typed): one of no type is refused, "A reply's 'r' has no type"; arithmetic stays
  `checkReplyAnnotations`', which covers every function now, not only handlers. A reply of one
  call forwards it and isn't checked here.
- **js `genTyBody`** and **erlang's** (the one erlang fallback the survey found: a slot of no type
  dropped the reply's `ty`): an internal error. Erlang's env takes a bind's type (not a local
  function's) and a cell's by name.
- **A call for one value replies one:** "'g()' replies Integer, Integer, and this takes one
  value", by a function value's signature or what an own function replies. Four runtime arity
  tests became compile tests (`higher_order`, `return`, `lineal_form`), and `call_arithmetic`'s
  reply of arithmetic on `Anything`.
- **`valueTypeOf` types more:** a call through a function-typed name (a lambda bound here first),
  a send to a dependency's class (by name or address) or to the dependency itself, to a class
  here, to an actor or anything (`Anything`), a header member's read, an element made from a tag
  (`Actor`), arithmetic beside a recursive call, functions calling each other; `repliedTypes`
  reads the names a body binds. A lambda's read of a local around it carries its type.
- A dependency's type a name holds, never written, is registered for the code generators
  (`registerServiceTypes`); `markFieldTypes` runs again after the binds are typed, reads untyped
  binds, destructured items, a type construction and a class's constructor params.
- Reply `ty`s that were dropped are now on every target's expectations.
- Rust: a typed call through a function value is read into its type where it's made.
- Left for follow-ups (top of To Do): `rust-s-unknown-type-is-value-goes` (rust's `Value`
  fallback), `the-checks-meet-no-unknown-type` (the checks' unknown skips, the destructure items'
  order, `returnShapes`' `Anything`).
- Notes: `notes/every-name-is-typed-2026-12-08.md`, "A reply's value, and a call for one value".

## Sent back from review (2026-12-08), answered

The work stays on `t/no-type-is-a-compile-error-everywhere` (origin): resume there.

**A regression.** A reply that reads a rest param's element directly is refused; `main` compiles
each (compiled on js and erlang, 2026-12-08):

```brevity
@bare = (...args) -> { return args[0] }         \ "A reply's value has no type: nothing gives one"
@pos = (...args) -> { return v: args[0] }       \ the same
@named = (...args) -> { return v: args["k"] }   \ the same
@bound = (...args) -> {                         \ compiles
  a = args[0]
  return a
}
```

An element of an `Anything` is `Anything`, as the bound form has it. Likely cause, from the diff
(not traced): the reply check's scope (`markCallValues`, src/validate.js) sets only the params
with a type written, and a rest param has none. The suite is green because its tests bind the
element first. Fifteen other reply shapes compiled on both targets.

**"A call for one value replies one" is confirmed** (the user, 2026-12-08): a positional arity
that doesn't match what takes it is a compile error, and a plain bind of a call that may reply
more than one positional value doesn't compile. Taking the first and discarding the rest does:

```brevity
f = (x Integer) -> {
  if x > 0 { return x }
  return x, x
}
a Integer = f(1)        \ compile error: 'f()' replies Integer or Integer, Integer, and this takes one value
a Integer, ... = f(1)   \ compiles
```

The branch does both already (compiled on js; not run).

Before readying again:
1. The rest param in the reply check's scope, as `Anything`: the three forms above compile.
2. Tests, at runtime on every target: `@bare`, `@pos` and `@named`, each replying its value with
   its own `ty`.
3. The note (`notes/every-name-is-typed-2026-12-08.md`, "A reply's value, and a call for one
   value"): the rule as the user's, with `a T, ... = f()` as the way to take a reply of varying
   arity.
4. A runtime test, every target, of `a Integer, ... = f(1)` with the `f` above, on each of its
   paths.
5. Self-review (memory/ticket_worktrees.md) before readying: probe reply shapes the suite doesn't
   have.

The deferred half stays with its follow-ups (To Do): `rust-s-unknown-type-is-value-goes`,
`the-checks-meet-no-unknown-type`.

## Answered (2026-12-08)

1. A rest param is `Anything` in the reply check's scope (`markCallValues`' `paramType`, src/validate.js),
   for a function's params and a lambda's. A name of anything replied is marked on it, or on its
   field for a name-only one (`return args`), and js's and erlang's taggers read that mark: the
   targets keep no type for a rest param. `@bare`, `@pos`, `@named` and `@bound` compile.
2. and 4. `reply_untyped_names.test.js`, "a reply of a rest param's element", every target:
   `args[0]` replied bare and named, `args["k"]`, each with its own `ty`; and `a Integer, ... =
   f(x)` on both of `f`'s paths. A compile test of `a Integer = f(x)` refused.
3. The note states the rule as the user's, with `a T, ... = f()` for a reply of varying arity,
   and a rest param's element as `Anything`.
5. Probed on js, erlang and rust, each compiles: `return args`, `all: args`, `:args`, a lambda's
   rest param, a bound element, a destructure of the rest, a private function replying an
   element, a guard replying one.

## Sent back from review, again (2026-12-08), answered

The work stays on `t/no-type-is-a-compile-error-everywhere` (origin): resume there. The first
send-back's five points are done.

**A second regression.** A read of a constructor param published with `@`, through an instance an
untyped file-level bind holds, directly in a reply:

```brevity
Box = *(n Integer, @label: Text) -> {
  @count *Integer = 0
}
b = Box(1, label: "y")
```

| Reply | `main` | The branch |
|---|---|---|
| `@f = { return b.label }` | compiles | "A reply's value has no type: nothing gives one" |
| `@f = { return l: b.label }` | compiles | "A reply's 'l' has no type" |
| `@f = { b.label }` | compiles | "internal: a reply's value reached js codegen with no type" |
| `@f = { return b.count }` (a declared cell) | compiles | compiles |
| `l Text = b.label`, then `return l` | compiles | compiles |
| `(p Box) -> { return p.label }` (a typed param) | compiles | compiles |

Compared on js (2026-12-08); the first failure showed on js, erlang and rust. The third row is a
valid program reaching codegen's internal error, which validation is there to make unreachable.

Both regressions were found by compiling ordinary reply shapes the suite doesn't have. The
self-review after the first probed rest params only. The check is new and meets every reply in
the language.

Before readying again:
1. A read of an instance's published constructor param is typed, as a declared cell's read is
   (`a-read-of-an-instance-s-public-cell-replies-untyped`, `markFieldTypes`): the three forms
   compile.
2. Tests, at runtime on every target: those three, each replying `"y"` with `ty: Text`.
3. A broad probe, its shapes listed here: each way a value is read (a cell, a published param, a
   member, an element, a call, a field of a type, a field of anything), through each holder (an
   untyped bind at file level and in a body, a typed name, a param, a cell), each written bare
   (`return v`), named (`return k: v`) and as a function's whole value (`{ v }`). Compiled on js,
   erlang and rust, against `main`: what `main` compiles, the branch compiles.

Shapes already compiled clean on the branch (js and erlang, some on rust): a list's element and
`List.first`, `??`, comparisons and `not`, Text functions and interpolation, an `if` as a value,
`List.map`/`filter`/`size`, a lambda bound and called, a destructured call, a type's field and
construction, an optional field, a union param, an instance's call and its mixed reply, `self`,
`Anything` bound and replied, a cell after a writer, a private function, `null`, `over`, a
function value, a tuple bound, spread and written, nested lists, `as`, a rest param destructured.

## Answered, again (2026-12-08)

1. A read of a constructor param an instance publishes (`b.label`, `@label: Text`) is the param's
   type: `markFieldTypes`' `fieldOf` (src/call_types.js), and `valueTypeOf` for the read parsed as a
   send (`classMethods` gives the class, its `initParams`' `accessor`). The three forms compile on
   js, erlang and rust.
2. `instance_replies.test.js`, every target: `return b.label`, `return l: b.label`, `{ b.label }`,
   each `"y"` with `ty: Text`.
3. The broad probe (a script, compiled with `main` and with the branch on js, erlang and rust):
   178 shapes, 534 compiles, none `main` compiles that the branch refuses. Reads: a cell, a
   published param, a call, an element (`H[0]`), `List.first`, `List.size`, a term's field, a field
   of anything, the holder itself. Holders: an untyped bind at file level and in a body, a typed
   local, a cell of a class's instance, a cell of a List, a term, `Anything` and `Integer`, a local
   List and term, and params of a class, a List, a term, `Anything`, `Actor` and a rest param. Each
   written bare, named and as a function's value; and each read in a lambda's body, passed to
   `List.map` and bound and called. It found two more, fixed: a local List's element (`ys[0]`, an
   `IndexExpr` whose `index` `inferType` doesn't read before lowering) is its element or null; a
   field of a value of anything (`p.k`) is `Anything`.

## Sent back from review, a third time (2026-12-08), points 1, 2 and 5 answered

The work stays on `t/no-type-is-a-compile-error-everywhere` (origin): resume there. The second
send-back's three points are done: `b.label` in its three forms is typed and tested at runtime on
every target, and the 178-shape probe holds.

The review probed 52 more reply shapes, compiled on js, erlang and rust against the branch's base
(`45375de38`; `main` is 2 ahead), and ran on js and erlang the ones compiling couldn't settle. 44
compile the same on both: inherited calls (`U = T ^ *{…}`, `k.who()`, bare and named), a class's
param read (`Box = *(n Integer) -> { @get = { return n } }`), a class's call of its own `@a()`, a
term block's function (`Label.shout("x")`), `fact` and mutual recursion bare and named, `List.find`,
`once(n)`, `m ?? 0`, `-n`, `not even(n)`, a `sub` handler, a `repeat` loop's local, a named tuple,
a mixed reply (`return 1, v: "x"`), `{ pair() }`, `b.pair()`, an `if` as a value bare and named,
`Text.size`, a cell's element, a lambda bound and called bare and named, a lambda replying in
`List.map`.

**1. A regression: `reduce` replied.**

```brevity
@seeded = {
  xs List[Integer] = [1, 2, 3]
  return reduce 0, xs, (a Integer, x Integer) -> a + x
}
@unseeded = {
  xs List[Integer] = [1, 2, 3]
  return reduce xs, (a Integer, x Integer) -> a + x
}
```

| | the base | the branch |
|---|---|---|
| `@seeded` | compiles; replies `[6]` (js, erlang) | "A reply's value has no type: nothing gives one" |
| `@unseeded` | compiles; replies `[6]` (js, erlang) | the same |

`valueTypeOf` (src/validate.js) doesn't type a `ReduceExpr` (nor does `inferType`'s path reach
it there). The suite is green because `__tests__/keywords/reduce.test.js` binds the value first
(`result Integer = reduce 0, nums, &add`). `reduce`'s type is its function's reply (a seed's type
merged in; unseeded, the element's, or null for an empty List: `Integer | null`, as the bound form
writes it). Check `over` replied as a value the same way while there: it compiled in the earlier
probe, but bound.

**2. A decision for the user: `return f()` where `f` replies more than one value.**

```brevity
pair = () -> { return 1, 2 }
@f = { return pair() }                \ the branch: "'pair()' replies Integer, Integer, and this takes one value"
@g = { pair() }                       \ the branch: compiles (the function's whole value)
Box = *{ @pair = { return 1, 2 } }
b = Box()
@h = { return b.pair() }              \ the branch: compiles
```

Refused the same: `@pair()` (an own public function), a lambda bound in the body
(`pair = () -> {…}` inside `@f`), named slots (`pair = () -> { return a: 1, b: 2 }`), and a reply of
varying arity (`g = (x Integer) -> { if x > 0 { return x }; return x, x }`, `return g(x)`).

On the base each compiled, and failed at run time on js and erlang where the call replies more than
one value: "'value': the destructure got 2 values for 1" (named: "got 0 values for 1"); the one-value
path of `g` replied `[1]`. So the branch turns a run-time failure into a compile error, but
unevenly: `{ pair() }` and `b.pair()` still forward, and this ticket's Done says "A reply of one call
forwards it and isn't checked here" (`markCallValues`: `typed` skips a forwarding reply, but
`oneValue` is run on every `Reply`/`Return` field, forwarding or not).

Two readings (the user's call; the review leans (b)):
- **(a) A `return` of one call takes one value.** Keep the refusal; say it as a reply's
  ("'pair()' replies Integer, Integer: a reply of it forwards one value"), and refuse `{ pair() }`
  and `b.pair()` alike, or say why they differ.
- **(b) A reply of one call forwards that call's reply whole,** whatever its arity, as Done says and
  as `{ pair() }` and `b.pair()` do. `oneValue` skips a reply that forwards one call (the
  `forwards` test already there). The run-time failure of forwarding several values is a bug: fixed
  here (js and erlang: a forwarded reply isn't destructured into one slot), or filed in Exterminate
  and named here.

Before readying again:
1. `reduce`, seeded and not, typed as a reply's value; `over` checked the same way.
2. Runtime tests, every target: `@seeded` and `@unseeded` above, replying `[6]` with `ty: Integer`
   (unseeded: as the bound form's type gives it).
3. Once the user has chosen (a) or (b) (asked in chat, 2026-12-08; written here as a decision when
   answered): for (a), the error said as a reply's, `{ f() }` and `b.f()` treated alike, compile
   tests for each form above; for (b), the check skipped for a forwarding reply, and runtime tests,
   every target, of `return pair()`, `return @pair()`, a bound lambda's, named slots, and both
   paths of `g`, each replying the call's whole reply. If the run-time fix is filed instead, its
   slug here.
4. The note (`notes/every-name-is-typed-2026-12-08.md`, "A reply's value, and a call for one
   value"): the rule as decided for a forwarded reply.
5. Self-review: the reply shapes above that compiled are the start of the list; add each keyword
   form that makes a value (`reduce`, `over`, `once`, `catch` with a label, `repeat`), each as a
   reply's value bare, named and as the function's whole value.

## Answered, a third time (2026-12-08)

1. `reduce` is typed as a value: its function's reply with the seed's type; unseeded, the element's
   or null (`reduceType`, src/type_infer.js; `inferType` for a lambda written there, `valueTypeOf`
   for a function named, `&add`). `over` replied was already typed (`inferType`'s `OverExpr`).
2. `keywords/reduce.test.js`, "reduce — replied as a value", every target: seeded and unseeded
   reply `[6]` with `ty: Integer`; unseeded of an empty List, `[null]` with `ty: null`; by a named
   function in a named field.
5. A keyword-value probe (`once`, `over`, `reduce`, each bare, named, as the whole value and bound;
   `repeat` and `catch` aren't values on `main` either) and the 178-shape probe again: 654 compiles
   against `main`, no regression. Found and fixed: `b = once(rate)` then `return b` on erlang (a
   kept bind's value is marked for the targets); an untyped bind of a `reduce`, or of an `if` of a
   data type, is a typed bind, so rust reads it as one with the type written (an `if` whose branch
   is a `reduce`, `b = once(…)`), and a reduce's fold passes through rust's `toJsonValue` as the
   Value it is. The unseeded `reduce` into a bind written `Integer` (two tests) is refused as a
   nullable, as `reduce.test.js` writes it (`Integer | null`): the tests write the union.

## Decided (the user, 2026-12-08): (b)

The user's answer, on this ticket: "The correct answer is that the full reply tuple propagates to
the outer reply. I think that is (b)."

A reply that is one call is that call's reply: the full reply Tuple propagates, whatever its arity
and named part, for an own function (`return pair()`, `{ pair() }`, `return @pair()`, a bound
lambda) as for a call on an instance (`return b.pair()`). The one-value check skips such a reply;
the caller counts its arity as the called function's. Run-time: `return pair()` and `{ pair() }`
forward on js, erlang and rust as `return b.pair()` does (on `main` both fail: js "'_': the
destructure got 2 values for 1"). Points 1, 2 and 5 were done before the decision.

## Answered, a fourth time (2026-12-08)

3. (b), as decided. The one-value check skips a reply of one call (`markCallValues`,
   src/validate.js); a function's shapes are the forwarded call's (`returnShapes`' `forward`
   resolver, `ownCallShapes` in src/return_shapes.js), so `x Integer, y Integer = @f()` checks
   against `pair`'s two. `as_check` lowers a sole call on an own function or a lambda local,
   whose callee doesn't reply one positional value on every path, to a Tuple bind spread, as a
   call on an actor was; `markForwardedReplies` tags it as the callee's (src/call_types.js). Run
   time: a Tuple bind keeps a call's reply whole in a branch (js `branchBindValue`, rust
   `genRustBranchBind` and `genRustIfExpr`'s binds, erlang a function value's call), and rust
   tags a spread from a guard by its values. `functions/forwarded_reply.test.js`, every target:
   `return pair()`, `{ pair() }`, `return b.pair()`, `return @twice()`, a chain through
   `@returned()`, a lambda local, named slots, a mixed reply, both paths of `vary`, a caller's
   destructure, a guard, each branch of a tail `if`, a class's function; and, compile errors,
   one value still taken by a field among others (`return pair(), 3`) and a named one.
4. The note (`notes/every-name-is-typed-2026-12-08.md`, "A reply's value, and a call for one
   value"): a reply of one call is that call's reply, with the user's words, and where one value
   is still taken.
