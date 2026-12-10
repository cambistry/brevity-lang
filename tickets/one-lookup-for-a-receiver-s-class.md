---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/one-lookup-for-a-receiver-s-class
---
# One lookup for a receiver's class

From the reviews of `erlang-a-param-of-an-actor-or-null-receives-null` and
`destructuring-a-function-s-forwarded-instance-reply` (2026-12-09). Agreed with the user in chat,
2026-12-09, in place of per-shape follow-ups.

Every name has a type (notes/every-name-is-typed-2026-12-08.md), yet each pass that needs "which
class is this receiver, so which method, so what it replies" works it out for itself, with its own
scope and its own exact match on the type:

- `valueTypeOf` (src/validate.js): a call's value.
- `inferType` (src/type_infer.js).
- `resolveObjType` (`validateBody`, src/validate.js), falling back to a side table,
  `localActorTypes`.
- `scopeTypesEnc` (src/return_shapes.js), read by `forwardFrom`'s `objType` for a forwarded
  reply's shapes.
- `mayHoldBuiltActor` (src/codegen/erlang/statements.js), which
  `a-lambda-over-a-list-of-actors-replies-wrong` gives one more exact match, `Anything`.

Survey first: these five were found reading two tickets' diffs, not by a search. List every place
that maps a receiver to a class (rust's and js's codegen too) before the code.

Two holes repeat across them, each fixed so far one lookup at a time:

- **A union isn't read by its members.** `Counter | null` matches no class. Fixed in
  `mayHoldBuiltActor` and in `valueTypeOf` (d051ea69); still open in `forwardFrom`'s `objType`.
- **An actor bind has no class as its type.** `valueTypeOf` types a construction as `Actor`, and
  the class is kept in `localActorTypes`. The note's open question: "Actor and function binds,
  kept untyped on purpose today".

## Want

1. **An actor bind's static type is its class** (`c = Counter(5)` is a `Counter`; an actor of no
   class known here, `Actor`): the note's recommendation, the user's ok 2026-12-09. Written into
   the note as a decision, and `localActorTypes` goes.
2. **One function** gives the class or classes of a receiver expression where it's written, from
   that one type: a name, a cell, a construction inline (`Counter(5).get()`), a union by its
   members, null dropped where it's ruled out (an `if`'s else, after a guard's `return`). The
   lookups above call it and lose their own matching.
3. A union of two classes (`b @Box | @Bin`): a call is typed by the methods' replies, one type
   where they agree, their union where they differ.

## Cases, each a runtime test on every target

Refused or an internal error today, on `main` d051ea69:

```brevity
Counter = *(n Integer) -> {
  @get = () -> value: n
}
@Box = *{ @who = { return "public" } }
@Bin = *{ @who = { return "bin" } }

\ A forwarded reply's shape: "only some of its paths return it"
bound = () -> {
  c = Counter(5)
  return c.get()
}
inline = () -> { return Counter(5).get() }
nullable = (c Counter | null) -> {
  if (c == null) { return value: 0 }
  return c.get()
}

\ js and erlang: "internal: a reply's value reached js codegen with no type"; rust compiles
guarded = (b @Box | null) -> {
  if (b == null) { return "none" }
  return b.who()
}
either = (b @Box | @Bin) -> { return b.who() }
```

Each of the first three with a caller's `:value Integer = f(…)`.

Also:

- A name no path returns, through a forwarded instance reply (`:nope Integer = tp(Counter(10))`,
  `tp = (c Counter) -> { return c.get() }`), says "only some of its paths return it"; a plain
  function's message is "it returns no named 'nope'". One message.
- A lambda local forwarding a call (`f = () -> { return g() }` in a handler, then
  `:value Integer = f()`) is refused the same way, for an own function `g` as for an instance's
  method. `forwardFrom` returns null for a lambda local's inner call. Not a receiver's class:
  split it off if it isn't settled by the one lookup.

## A destructure's receiver (2026-12-09)

From the review of `rust-a-destructure-of-a-call-on-a-cell-held-instance-goes-out-on-the-wire`,
which reads a cell as a receiver in rust's and erlang's destructure emitters
(`genRustDestructureAssignBody`, src/codegen/rust/statements.js; `heldInstance`, both targets'
expressions.js): two more lookups by the receiver's form. Still sent on the wire
(`op: both, to: null`, the handler never replying), on `main` 94caf540 and on that branch merged:

```brevity
Box = *(n Integer) -> {
  @both = () -> { return n, "box" }
}
bx *Box = Box(3)
boxes *List[Box] = [Box(4)]
@listElem = {
  n Integer, l Text = (boxes[0] as Box).both()
  return "#{n} #{l}"
}
@localOfCell = {
  b = bx
  n Integer, l Text = b.both()
  return "#{n} #{l}"
}
```

| | js | erlang | rust |
|---|---|---|---|
| `listElem` | `'4 box'` | on the wire | on the wire |
| `localOfCell` | `'3 box'` | `'3 box'` | on the wire |

Cases here, every target. That ticket's Done names an `over` loop's element and a pointer local
as read the same way, with no test: test both here.

## Folds in

- `a-reply-of-a-call-on-an-actor-of-a-union-is-an-internal-error` (Exterminate): its two cases are
  `guarded` and `either` above.
- `a-call-on-a-nullable-actor-name-has-no-type-where-null-is-ruled-out` (To Do): marked covered.

## Survey (2026-12-09)

About 45 places map a receiver to its class: 21 in the front end, 4 in js codegen, about 16 in rust,
about 10 in erlang. They match six ways; only four read a union by its members
(`lowerPointerWrites.classOf`, rust's self-bearing cell, erlang's `refCellTypeIsSelfBearing` and
`mayHoldBuiltActor`), and a few drop null (`valueTypeOf` on a call's receiver; through
`classOfNullable`: js's cell member read, rust's `heldInstance`, `isStateChildCall`, the `over`
element). The shared helpers: `classNameOf` (enc_names.js; a union gives undefined),
`classOfNullable` (one member left after null, else undefined), `isInstance` (type_enc.js),
`classOfEnc` and `classEnc` (validate.js).

Front end, exact only: `resolveObjType` and its near-copy `forwardFrom.objType` (validate.js),
`classMethods` (and `subSlots`), `inferExpressionTypeEnc`, `localActorTypes`, call_types.js's
`classOfType` (twice) / `classOfValue` / `fieldOf`, effects.js, chains.js, bare_calls.js,
public_classes.js, type_patterns.js, type_namespaces.js, type_paths.js, `lowerCellMemberReads`.
Codegen: js `childActorVars`, DotAccess cell read (`classOfNullable`); rust `heldInstance`,
`instanceReceiverClass` (an own call only), `selfSpawnedRefs` (a Map), `classParams`,
`isStateChildCall` (a copy of `heldInstance`'s cell part), `instanceLocals`, `pointerLocals`;
erlang `heldInstance` (boolean; Identifier/RefRead/call only), `selfSpawnedRefs` (a Set, no
class), `classParams`, the cell check at expressions.js:972 (no null strip), and
`selfSpawnedClassMap`, written and never made (dead).

Plan: one module (`receiverClasses(type)`: the classes of an encoded type, a union by its
members, null dropped) that `classOfEnc`, `classOfNullable` and the exact matches call; then the
lookups above moved to it, the near-copies merged; the ticket's cases each a test on every target.

## Done

On `t/one-lookup-for-a-receiver-s-class`.

- `receiverClassesBy` (src/receiver_classes.js): an encoded type's classes, a union by its
  members, null dropped; and `classEncIn` (a class's encoded type, a public one's too). Each pass
  names a member's class its own way and asks through it.
- Want 1: an actor bind's static type is its class, in the note (every-name-is-typed: the open
  question settled). `validateBody` types such a name in scope where it's bound;
  `localActorTypes` is gone, its four readers reading the scope.
- Want 2, the lookups the cases reach: validate.js (`resolveObjType`; `resolveCall`, which takes
  a receiver expression, a construction inline too; `forwardFrom`, resolving in the scope where
  the call is written, given to a lambda local's forwards too; `valueTypeOf`'s call; the
  constructor-arg requirements), call_types.js (`markCallResultTypes`, `markForwardedReplies`:
  their exact match missed every public class, `:Box` named `Box__pub` here), as_check.js
  (`onUntyped`), enc_names.js (`classOfNullable`, js's, rust's and erlang's), rust
  (`instanceReceiverClass`, any receiver by its type; `heldActorValue`), erlang (`heldInstance`,
  any receiver by its type but a member of another actor, `d.c.n()`, reached through it as
  before; `mayHoldBuiltActor`). The rest, still exact, are filed:
  `the-receiver-lookups-still-matching-one-type` (To Do).
- Want 3: a call on a union of classes is typed by their methods' replies (`valueTypeOf`,
  `markCallResultTypes`), one type where they agree, their union where they differ; its shapes are
  each class's method a path (`callReturns`, `callShape`).
- The two "Also" items: a name no path of a forwarded reply returns says "it returns no named
  'x'", as for a plain function; a lambda local forwarding a call (an own function's, an
  instance's) has its shapes.
- Tests on every target, `classes/receiver_class.test.js`: the forwarded replies (bound, inline,
  nullable given an instance and null), `guarded` (instance and null), `both`, a union's call
  replied, bound, typed and of differing types, the lambda locals; the destructure's receivers (a
  List's element, a local of a cell, an `over` element, a pointer local); the message.
- `a-reply-of-a-call-on-an-actor-of-a-union-is-an-internal-error` is covered here (`guarded`,
  `either`, `both`).

### Probed

| Shapes | Target | `main` | Branch |
|---|---|---|---|
| `bound`, `inline`, `nullable` destructured | js, erlang, rust | "only some of its paths return it" | replies |
| `guarded`, `either`, `both` | js, erlang / rust | internal error / wrong reply | replies |
| a call on a union bound, typed, of differing types | js, erlang / rust | no type / doesn't build (`bv_held_send` a Value) | replies |
| `listElem` / `localOfCell` destructured | erlang, rust / rust | on the wire | replies |
| a union's call in a class's function, a guard there, a lambda local | js, erlang, rust | (not run) | replies |
| `:nope Integer = tp(…)` | js | "only some of its paths return it" | "it returns no named 'nope'" |

Not here: destructuring an `if` of forwarded calls (`:value Integer = if (n == 0) bound() else …`)
gets "the destructure got 0 values for 1" at run time on every target, which is
`one-answer-to-what-a-call-replies`'s case of an `if` of calls.
