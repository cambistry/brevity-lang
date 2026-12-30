---
created: 2026-12-29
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
