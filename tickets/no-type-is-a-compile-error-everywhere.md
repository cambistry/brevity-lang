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
