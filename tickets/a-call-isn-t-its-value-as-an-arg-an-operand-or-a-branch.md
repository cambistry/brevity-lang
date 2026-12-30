---
created: 2026-12-29
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-call-isn-t-its-value-as-an-arg-an-operand-or-a-branch
---
# Fix: a call isn't its value as an arg, an operand or a branch

Problem: a local function's call, given straight to a stdlib function, arrives as its whole reply.

```brevity
keys = ["a", "b"]
@index = (l Text) -> {
  keyOf = (x Text) -> Text.before(x, ":")
  return List.index_of(keys, keyOf(l))       \ "b: 1": js, erlang -1; rust 1, right
}
@has = (l Text) -> {
  keyOf = (x Text) -> Text.before(x, ":")
  return List.contains(keys, keyOf(l))       \ js, erlang false; rust true, right
}
@concat = {
  get = (k Text) -> Text.split(k, ",")
  return List.size(List.concat(get("1,2"), get("3")))   \ js 2, erlang an error; rust 3, right
}
```

Bound first, each is right, and so is a file-level function's call.

Problem: an `if` of several values loses a branch of one, and its typed slots go unchecked.

```brevity
pair = () -> { return 1, 2 }
other = () -> { return 3, 4 }
one = () -> { return 9 }
@rest = (m Integer) -> { x, ... = if (m == 0) pair() else one(); return x }     \ 1: js, erlang 9; rust an error
@value = (m Integer) -> { x, ... = if (m == 0) pair() else 5; return x }        \ 1: an error, every target
@typed = (m Integer) -> { x Text, y Integer = if (m == 0) pair() else other(); return y }   \ compiles
```

Problem: a waited call in a short-circuit's right operand isn't its value.

```brevity
use Command
K = () -> *{ @xs = { return [1, 2, 3] } }
k = K()
@nested = { b = false or List.size(List.map(Command.args, (a Text) -> Text.size(a))) == 3; return b }   \ an error, every target
@inst = { b = false or List.size(k.xs()) == 3; return b }                                               \ erlang an error
```

From `a-call-s-reply-as-a-call-s-whole-args-is-not-spread-into-them`:

Found working `a-tuple-is-refused-as-a-slot-s-value`; `main` (f98984416) has it.

Problem: a tuple standing as a call's positional arg spreads into its args when a name holds it, and
doesn't when a call replies it, for an own function and a constructor alike.

```brevity
made = () -> {
  ...t = (1, 2)
  return t
}
two = () -> { return 1, 2 }
Box = (y Integer, x Integer) -> *{ @get = { return x } }
add = (a Integer, b Integer) -> a + b
@a = { return Box(made()).get() }   // refused; expect it compiles
@b = { return Box(two()).get() }    // refused; expect it compiles
@c = { return add(made()) }         // refused; expect it compiles
@d = {
  ...t = (1, 2)
  return Box(t).get()               // compiles, as it should
}
```

`'Box()' call doesn't match any constructor clause: (Integer, Integer). Got 1 positional.` (`add`:
`doesn't match any function signature`.) The signature check counts the call as one arg before
`spreadTupleArgs` would spread it.

## Expect

The tree says whether a call is taken as one value or as its tuple, wherever it stands.

1. **A local function's call is its value as a stdlib arg:** `1`, `true` and `3`, with a capture too. On
   js the arg is `BvObject.pack(await …)` with no `BvObject.one`.
2. **An `if`'s branch of one value, taken whole, is a tuple of that value:** `9` and `5`
   (`markTupleIfs`, src/call_types.js).
3. **An `if`'s typed slots are checked against each branch,** as a call's paths are: `@typed` is refused as
   `x Text, y Integer = pair()` is (`checkAnnotationCovers`, src/validate.js).
4. **`@nested` and `@inst` reply `true`,** through opre for the service's.
   - Rust knows a waited reply by a regex over its generated code (`WAITED_REPLY`,
     src/codegen/rust/expressions.js). The default, by notes/codegen-decides-nothing-2026-12-22.md: it goes, and the
     tree says so. The older ticket left that to the user.

- **From `a-call-s-reply-as-a-call-s-whole-args-is-not-spread-into-them`:** it spreads either way (notes/tuple-is-no-type-2026-12-23.md).
  
  An instance method's args are their own ticket, `a-tuple-spreads-into-an-instance-method-s-args`.

Tests: a runtime test of each on every target, each kind of callee in 1 (a file function, a local, a
closure); a `front` test of 2's form and of 3's refusal.

## Merged from

- `a-local-function-s-call-as-a-stdlib-arg-isn-t-its-value`
- `a-destructure-of-an-if-checks-its-typed-slots-and-takes-apart-a-branch-of-one-value`
- `a-service-read-given-to-list-map-in-a-short-circuit-s-right-operand-isn-t-its-value`
- `a-call-s-reply-as-a-call-s-whole-args-is-not-spread-into-them`

Each holds its own history, probes and send-backs. What is listed above was rechecked on `main`
(6e6837d42, 2026-12-29), but where it says otherwise.

## Done

On `t/a-call-used-as-a-value-is-its-one-value`, this child's commit.

- **1, a local's call as a stdlib arg:** the front end puts a call through a function value (a local,
  a capture, a param) under its `as`, as an own function's (src/as_check.js `fnValueCall`), given to a
  List, Text or Math function, as a size's value, as the list `over`, `reduce` and a sort walk, and as
  a tuple's slot (`(one(), 6)`, which failed on js and erlang on `main`). Rust's `as` reads an inlined
  local call (`_precomputedTy`) and a call through a function value (`FN_VALUE_ONES`, `fnValueTyped`)
  as the value they already are.
- **2, an `if`'s branch of one value:** taken apart, it is a tuple of that value
  (src/call_types.js `markTupleIfs`, run once more before `lowerAs` so a call there is under its `as`).
  Held whole as one value of `Anything`, it stays as it is.
- **3, typed slots:** checked against each branch's slots, positional and named
  (src/validate.js `ifSlots`): "Cannot bind 'x Text' to the if: a branch can give Integer there".
- **4, a waited call in a short-circuit's right operand:** a call on an instance left in place is under
  its `as` (`instanceRead`); a dependency's read, as its type's tag (`replyAs`), with the list a List
  function walks marked a send operand (src/codegen/send_operands.js). Rust's `WAITED_REPLY` and the
  binary operand's await regex are gone: a waited read is one whose `to` is another program's address.
  js's `as` of a member call packs only a send's (`isSendCode`), the one place a member call's code
  isn't already its value.
- **From `a-call-s-reply-as-a-call-s-whole-args-is-not-spread-into-them`:** superseded by
  notes/several-values-take-the-spread-2026-12-28.md: `Box(made())` is refused ("several values are
  placed by '...'"), and `Box(...made())`, `Box(...two())`, `add(...made())` give 2, 2, 3 on every target.
- js and erlang still tell a call's whole reply by its code (`genValue`, `genExprScalar`): filed
  `js-and-erlang-read-a-call-s-reply-form-off-its-node` (To Do), beside rust's
  `rust-reads-a-reply-s-form-off-its-node`.

Tests: `__tests__/functions/call_as_one_value.test.js` (every target),
`__tests__/front/functions/call_as_one_value.front.test.js`, two refusals in
`__tests__/front/destructure/if_sources.front.test.js`, `nested` in `__tests__/wire/command`.

### Probed

Run, replies as sent; `main` 45ea535e2.

| Shape | main js | main erlang | main rust | branch js | branch erlang | branch rust |
|---|---|---|---|---|---|---|
| `List.index_of(keys, keyOf(l))`, a local | -1 | -1 | 1 | 1 | 1 | 1 |
| the same, a capture / a param's function | -1 | -1 | 1 | 1 | 1 | 1 |
| `List.contains(keys, keyOf(l))` | false | false | true | true | true | true |
| `List.size(List.concat(get(…), get(…)))` | 2 | error | 3 | 3 | 3 | 3 |
| the local's call in a lambda's whole value, a named reply, a class's function | -1 | -1 | 1 | 1 | 1 | 1 |
| at file level (`fileIdx = List.index_of(keys, k(…))`) | 1 | 1 | 1 | 1 | 1 | 1 |
| `Text.size(pre(…))` | error | error | 3 | 3 | 3 | 3 |
| `List.map(get(…), f)`, `reduce(0, nums(), f)` | right | right | right | right | right | right |
| `...t = (one(), 6)`; `(a: one(), b: 6)` | error | error | 15 | 15 | 15 | 15 |
| `x, ... = if … pair() else one()` | 9 | 9 | error | 9 | 9 | 9 |
| `x, ... = if … pair() else 5`; else-if; a braced branch | error | error | error | 5 | 5 | 5 |
| `x, ... = if … pair() else { q = m + 1; if (q == 2) one() else 7 }` | unhandled | unhandled | error | 9 | 9 | 9 |
| `...t = if … pair() else 5`, then `x, ... = t` | error | error | error | 5 | 5 | 5 |
| `x Text, y Integer = if … pair() else other()` | compiles | compiles | compiles | refused | refused | refused |
| `false or List.size(k.xs()) == 3`, `true and …` | true | error | true | true | true | true |
| `false or List.size(List.map(Command.args, f)) == 3` (wire) | error | error | error | true | true | true |
| `Command` reads in `and`/`or`, an `if`'s branch, a loop, a guard (wire, the fixture's) | right | right | right | right | right | right |

Not probed: a class's own `if` destructure of a branch of one value (a file's and a handler's were); the
browser target beyond the shared test's run.
