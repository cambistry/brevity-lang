# Every name is typed — 2026-12-08

Extends `untyped-binds-take-their-value-s-type-2026-12-02.md`, which refuses a data bind nothing
types, to every name. Revisits `generic-function-args-2026-11-03.md`'s "generic-by-default"
private params: their callers type them.

## The problem

An untyped name is a state every pass meets and each settles its own way: skip the check, emit a
`Value`, omit the `ty`, give null. Leaks found on 2026-12-07/08 were each one such default:

- `ns = Lists.statuses` (the board) gave null elements until typed.
- A dependency's function replying a call has no inferred reply, so `to = Tickets.slug_of(…)`
  was refused (`a-dependency-s-function-replying-a-call-has-no-inferred-reply`).
- Rust's inliners fell back to `Value::Null` for a body they didn't know.
- `b.es`, an instance's public cell, replied with no `ty`, and was a `Value` on rust where a
  `BigInt` was meant.
- The rebind check skips a name whose first type is unknown; a destructure's untyped items
  skip the typed-item check.

Fixing each closes one path; the next leak has the same shape elsewhere.

## Direction

Every name has a static type, from one of:

1. **Written** on the name.
2. **Its value's**, for a bind (the 2026-12-02 rule). A destructure is a bind like any other:
   each name takes its slot's type (the user, 2026-12-08): a call's reply (the actor's own
   function's, a lambda's, an instance's class's, a function type's, a dependency's document,
   a Dir entry's read), a tuple's parts, a spread of a known shape. A function's declared reply
   shape (`: (Text, Integer)`) types each value it replies. More names than a known shape has is
   an arity error; a name no slot types is refused.
3. ~~**Its callers'**, for a private function's param.~~ Superseded by the decision below: a
   function's params are written.
4. **Where its function is passed**, for a lambda's param: one caller. `over`, `reduce` (the
   element for the seed when there's none), `List.sort`, `List.filter`, `List.map`; a param of
   a function type, by its args; a `sub` handler, by what its function replies (the actor's
   own, a dependency's document, an instance's class). Where none gives one, the param is
   refused (`typeLambdaParams`, src/validate.js).
5. **`Anything`, written.** The only way a name holds any value.

Where none gives a type, it's a compile error at that name. "Unknown" is never a state a pass
meets, so the passes drop their fallbacks, and rust's `Value` locals are the `Anything`s.

A rebind keeps its name's type; a value of another type needs a new name
(`a-rebind-of-another-type-compiles`, the user, 2026-12-08).

## Decision (2026-12-08, the user)

- **A function defines its callers' interface,** not the reverse: its params are written, never
  typed by its callers. An untyped param of a named function, a handler, a local function or a
  class's constructor is a compile error at the param. Source (3) goes, and with it the open
  questions of callers that disagree and of recursion.
- A lambda written where it's passed takes its params' types from there (4). A bare param
  (`x -> …`, `a, b -> …`) takes no type, so it's only that: bound to a name, it's a local
  function's, and refused.
- **`Anything` is a type,** the union of every type, written. It's not "no type". A `ty`
  reports a value's real type, never `Anything`.

## Evidence

The bv board: 441 params, 33 untyped, every one an inline lambda passed straight to
`List.filter`, `List.map` or `over`, typed by its collection under (4). No named function has an
untyped param. Generic named functions (`apply = (n, f)`) appear only in tests of the feature
(`__tests__/functions/higher_order.test.js`), and their callers type them under (3).

## Not affected

Generics proper, a signature relating its reply to its args across files (`first(xs List of T)
-> T`, `verify(Signed of T) -> T`), need declared type params. Untyped params never gave them;
they stay a separate question (`generic-function-args-2026-11-03.md`).

## Findings (2026-12-08)

An inventory of every name left untyped after inference, over the js project's tests (160 test
files hold one) and the board:

- **Actor and function binds** are most of it: an actor bind in 97 test files, a function bind
  in 63. Today they're exempted from the refusal by syntax tracing (`refuseUntypedBinds`:
  `isActor`, `known`, `callReplies`), not typed.
- **A local function's untyped params** (`apply = (n, f) -> …`): 19 test files, none in the
  board. Their callers agree on each param's type in all but a handful of cases, and those few
  are artifacts (an overload's clauses of different arity).
- **A handler's untyped param** is made `Anything` by the parser (`fromSlot`, src/parser.js), not
  written: 11 test files.
- **A `sub` handler's params**: 8 test files. The subscribed function's reply types them.
- **A destructure's items** from a call on an actor or a remote (`a, b = svc.f()`), from a local
  of no known shape, or from a call: 28 test files; 16 items in the board.
- **A lambda's param where it's passed**: `List.map`, `List.filter` and the rest already type
  it. `over` and `reduce` infer the element for the body but never record it on the param: 6
  test files.

Where an unknown type is met, the passes settle it each their own way:
- js drops a reply's whole `ty` when one slot's type is unknown (`genTyBody`).
- rust takes an unknown type as `Value` (`rustType`), and converting a `Value` to a type it isn't
  gives that type's default (`""`, `0.0`, `false`) unless the bind is strict (`convertFromValue`).
- The checks skip a value of unknown type (`checkAnnotationValue`, `checkAnnotationCovers`, the
  rebind check, `canJudgeEnc`).

## Open questions

- ~~**Callers that disagree.**~~ Superseded (Decision): no caller types a param.
- ~~**A function no caller in the file reaches.**~~ Settled (Decision): every function's params
  are written.
- ~~**Actor and function binds.**~~ Settled (2026-12-09, the user's ok): an actor bind's static
  type is its class (`c = Counter(5)` is a `Counter`); an actor of no class known here, `Actor`.
  A function bind's is its signature. Every pass that asks a receiver's class reads it from
  that one type (`one-lookup-for-a-receiver-s-class`), a union by its members, null dropped
  where it's ruled out.
- ~~**Recursion.**~~ Superseded (Decision): its own calls are checked against its written
  params.

## A reply's value, and a call for one value (2026-12-08)

- **A reply's value has a type,** as a bind's does: refused where nothing gives one ("A reply's
  'r' has no type"), arithmetic by `checkReplyAnnotations`' "requires a type annotation".
- **Call and return arguments have the same tuple shape, and feed directly into each other**
  (the user, 2026-12-09). A reply is a tuple as a call's args are; a value that is a call, wherever
  it stands as the reply (`return e`, a tail `e`, each branch of an `if` either way), passes the
  call's tuple on whole. So `return if (c) pair() else pair()` forwards, as the tail `if` does.
- **A reply of one call is that call's reply** (the user, 2026-12-08: "the full reply tuple
  propagates to the outer reply"). The whole Tuple passes on, whatever its arity, its named part
  and its tags with it, and is typed by it: `return pair()`, `{ pair() }`, `return @twice()`, a
  lambda local's `return p()`, and `return b.pair()` on an instance alike. No one value is taken
  from it, so no arity is checked there; a caller counts the reply as the called function's
  (`x Integer, y Integer = @f()` where `@f = { return pair() }`). A reply of varying arity
  forwards each path's. One value is taken only where one is asked for: a field among several
  (`return pair(), 3`), a named field (`return r: pair()`), a typed bind, an operand.
- **A call for one value replies one** (the user, 2026-12-08). A positional arity that doesn't
  match what takes it is a compile error: a reply's field among others or named, or a typed bind,
  of a call whose
  function replies several values, a name, or may reply more than one (`a Integer = f(1)`, `f`
  replying `x` or `x, x`): "'f()' replies Integer or Integer, Integer, and this takes one value",
  by a function value's signature or what the function replies. A reply of varying arity is
  taken by its first value and the rest discarded: `a Integer, ... = f(1)`. A bind of several
  values as one is a tuple (`x = two() as (Integer, Integer)`). (Superseded by
  `a-tuple-shape-types-only-a-function-2026-12-16.md`: a bind takes one value, and `as` a tuple
  shape is refused; several values are taken apart, `a, b = two()`.)
- An element of a rest param's values (`args[0]`, `args["k"]`) is `Anything`, replied with its own
  type, as a bind of it is.
- **Where a call's value comes from,** each typed: a call through a name of a function type, by
  its signature's reply; a send to a dependency's class's instance (`w Counter`, or typed by its
  address `./svc:Counter`), by its document; to an instance of a class here, by its method's one
  reply; to an actor of no class known here, or a value of `Anything`, `Anything`; a header
  member's read (`use CONFIG: cfg Text = …`), by its document. A function whose replies all call
  back into the functions being typed (`p`, `q` calling each other) takes the others' type.
- A dependency's type a name is found to hold, never written, is known to the code generators as
  one written is.

The targets drop their fallback: a reply's value of no type reaching js or erlang codegen is an
internal error (it dropped the reply's `ty`).
