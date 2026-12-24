---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/one-answer-to-what-a-call-replies
---
# One answer to "what does this call reply?"

Follow-up of `an-untyped-destructure-should-take-a-forwarded-reply-s-slot-types`, from its review.
Sibling of `one-lookup-for-a-receiver-s-class`: that one is "what class is this receiver", this one
"what does this call reply".

Problem: the question is answered at each place that asks, each following a different subset of
what a call can be. So each ticket types one more asker for one more kind of call, and the next
review finds the neighbour. In `src/validate.js` after that ticket (line numbers of its branch
merged onto `main` f9ac8e7d):

- `oneReplyShape` is called from six places (2216, 2491, 2663, 2695, 2701, and `destructureSlots`
  at 2240). Only 2240, a destructure of an own function's call, passes `forward`, so only there is
  a forwarded call followed.
- `forwardedShapes` (new there) and `forwardFrom` (5420, the reply check) each say what a
  forwarded call replies, separately.
- `ownCallShapes` (src/return_shapes.js) follows own functions and lambda locals; a method's
  forward goes through `classMethods` in `forwardedShapes` only.
- The arity a destructure is checked against is computed apart from its slots' types: a shape can
  have one and not the other.

Cases, each in a script of its own, refused on js, erlang and rust, on `main` and that branch:

```brevity
pair = () -> { return 1, 2 }
```

| Shape | Refusal |
|---|---|
| `K = *{ @both = { return pair() } }`, `k = K()`, `x, y = k.both()` | "'x' needs a type: nothing gives its slot one" |
| in a handler: `g = () -> { return pair() }`, `x, y = g()` | "Arity mismatch: 'g()' returns 1 positional value" |
| `g = (n Integer) -> { if n == 0 { return pair() }; return g(n - 1) }`, `x, y = g(2)` | the same arity message |

- The lambda-local case: check it first with
  `fix-erlang-a-lambda-local-s-braced-reply-of-a-captured-name-is-an-internal-error` landed (its
  `as_check` change forwards a lambda's sole reply of an own call).
- An `if` whose branches are both `pair()`:
  `fix-return-of-an-if-whose-branches-are-calls-of-several-values-says-no-type`.

Want: one function gives a call's reply shapes (arity and slot types together) for every kind of
call: an own function, a lambda local, a public function, a method on an instance, each followed
through what it forwards, recursion included. Every asker (a destructure, a bind, a reply, the
reply check) uses it; none computes its own. Where the answer isn't known, that one place says
why. The design goes in `notes/` first if it changes what is inferred.

Tests: the three cases, runtime, every target; and each asker crossed with each kind of call,
compiled.

## From review of `fix-return-of-an-if-whose-branches-are-calls-of-several-values-says-no-type` (2026-12-09)

`lowerReturnedIfs`' `several` (src/validate.js) is one more lookup this replaces: it asks whether
a branch's call replies several values, and knows only a direct call of the actor's own function.
Each below, in a script of its own, is refused on js, erlang and rust, on that branch merged onto
`main` 8e0feee4 and on `main`:

```brevity
pair = () -> { return 1, 2 }
other = () -> { return 3, 4 }
Box = *{ @pair = { return 5, 6 } }
```

| Shape | Refusal |
|---|---|
| `fw = () -> { return other() }`, `fp = () -> { return pair() }`, `return if (n == 0) fp() else fw()` | "A reply's value has no type: nothing gives one" |
| `b = Box()`, `return if (n == 0) b.pair() else b.pair()` | the same |
| `l = () -> { return 3, 4 }`, `return if (n == 0) l() else l()` | the same |
| in a class's function: `K = *{ @run = (n Integer) -> { return if (n == 0) pair() else other() } }` | the same |
| `g = (n Integer) -> { return if (n == 0) pair() else other() }`, `x Integer, y Integer = g(n)` (untyped too) | "Arity mismatch: 'g()' returns 1 positional value, and this destructure takes 2" |
| a lambda local returning the `if`, destructured: `l = (m Integer) -> { return if (m == 0) pair() else other() }`, `x Integer, y Integer = l(n)` | the same arity message |

These reply right there: one branch a forwarder beside a direct call, a public `@two()`, an own
call beside `b.pair()`, a class calling its own function.

Compiles on every target and fails at run time, both trees:

```brevity
@go = (n Integer) -> {
  v Integer = if (n == 0) pair() else other()
  return v
}
\ ex: { go: "'v': the destructure got 2 values for 1" }
```

Want it refused at compile time with the one-value message: a branch's call is asked what it
replies as any other value is.

The message: `return r: if (n == 0) pair() else other()` and a returned `if` with no `else` say "A
reply's … has no type"; the reason is that the call replies several values where one is taken.

## From review of `a-lambda-local-replying-a-call-of-several-values-on-an-instance` (2026-12-09)

Compiled only, on that branch merged onto `main` c1b47046 and on `main`; refused on both:

```brevity
Box = *{
  @pair = { return 1, 2 }
  @get = { return 2 }
}
b = Box()
run = (f Function) -> { return f() }
```

| Shape | Refusal |
|---|---|
| `w = () -> b.get()`, `return run(&w)` | js, erlang: "internal: a reply's value reached … codegen with no type"; rust compiles |
| `w = () -> b.pair()`, `x Integer, y Integer = w()` (untyped too) | every target: "Arity mismatch: 'w()' returns 1 positional value, and this destructure takes 2" |



## Tests (notes/front-end-tests-2026-12-22.md)

- The rule this ticket lowers is tested in `front`, against the tree's contract: the fields it adds
  to the contract (`the-tree-contract-and-its-check`) each with a `front` test, its refusals there.
- Its end-to-end tests narrowed to rendering cases: one per node kind and field value, per target,
  built from source. A shape that only re-checks the rule in a target is dropped once `front` holds it.

## Decisions (2026-12-24)

- The one answer is the typer's (notes/typed-tree-one-typer-2026-12-12.md decision 1): each
  function's `replyTy`, its values, and `repliesSelf`, whether a path replies the actor itself (a
  writer's `return self`, or a call of its own that may, forwarded). A writer's self is kept out
  of `replyTy` so a function's reply and its signature's `re` are the same; a call's `ty` still
  joins `Actor` in, as before. A call of such a function is marked `repliesSelf` too.
- `replyShape`, `replyOrSelf` and `forwardFields` are read from that answer in the front end and
  enter the tree's contract (src/tree_contract.js), each with a `front` test.

## Done

- src/typing.js: `replyTy` (self-free) and `repliesSelf` on each function walked; a call of one
  that may reply the actor is `repliesSelf`, its values besides kept for a function forwarding it.
- src/return_shapes.js `typedReplyShapes(fns)`: the typer's answer in `returnShapes`' shape. Every
  asker reads it: validate's `oneReplyShape`, `lowerReturnedIfs`' `several`, `callReturns` (its
  `forwardFrom` gone); as_check's `ownForward` (`ownCallShapes` gone). `returnShapes` keeps no
  `forward` param.
- src/call_types.js: `markReplyShapes` from `replyTy`/`repliesSelf`, on own calls, a lambda local's
  call, a `FnRef`, and a lambda given to what calls it (`Function`); `markForwardedReplies` from
  the forwarded call's `ty` alone (its class lookups gone).
- src/fn_forms.js: a signature's `re` is the function's `replyTy`.
- Codegen: `genLambdaAwareFnArg` (js) and `erlEachCall` (erlang) read the lambda's `replyShape` /
  `replyOrSelf`, not `returnShapes`. No allowlist place is left under this ticket.
- The two remaining shapes:
  - `v Integer = if (n == 0) pair() else other()` (and untyped, and in a class's function, a
    lambda, at file level, from a guard): refused, "'pair()' replies 2 values, and this takes one
    value" (validate `checkTypedValues`: an `if`'s branches each asked).
  - Rust, a lambda local's `return if (m == 0) pair() else other()`, destructured: the inliner gives
    each branch's reply (src/codegen/rust/statements.js).
- Found on the way, on `main` too: a lambda local whose last value is `if (m == 0) pair() else
  other()` (no `return`), destructured, failed on every target (js and Erlang took one value, Rust
  E0308). `lowerReturnedIfs` lowers it as it lowers `return if`.
- On the way: a `&Text` reply passed to a `&Text` param, or a class's read-only one, is taken
  (validate `takesLive`); `checkTypeValueSpreads` runs before the bodies' checks, so `...a` of a
  type's value in a reply keeps its own message.
- Tests: `__tests__/front/functions/call_replies.test.js` (each field, each kind of call);
  `front/functions/forwarded_reply.test.js` (the refusals); `functions/forwarded_reply.test.js` (the
  ticket's three cases and both lambda-local `if`s, every target); `front/contract.test.js`.
- Gate: generated code of 4055 corpus sources (js, erlang, rust) identical to `main` f74163ecc,
  but for lambdas given to a List function: those now read one value as it comes where the typer
  says one, and a writer lambda reads its reply as Erlang did.
- Follow-up: `every-function-the-typer-gives-a-reply` (top of To Do): functions made after the
  typer (`new@Pub`, `__clauses0`) and a few it leaves unwalked have no `replyTy`, so
  `fnSignatureForm` and `typedReplyShapes` keep a `returnShapes` fallback for them.

### Probed

`main` f74163ecc beside the branch; js, erlang, rust run unless marked.

| Shape | main js | main erlang | main rust | branch js | branch erlang | branch rust |
|---|---|---|---|---|---|---|
| `x, y = kBoth.both()` (method forwarding `pair()`) | 3 | 3 | 3 | 3 | 3 | 3 |
| `g = () -> { return pair() }`, `x, y = g()` | 3 | 3 | 3 | 3 | 3 | 3 |
| recursive `recur(2)` forwarding `pair()`, destructured | 3 | 3 | 3 | 3 | 3 | 3 |
| lambda local `return if (m == 0) pair() else other()`, destructured | 3 / 7 | 3 / 7 | build fails ("An if block can't hold a Return statement") | 3 / 7 | 3 / 7 | 3 / 7 |
| lambda local `-> if (m == 0) pair() else other()`, destructured | error | error | E0308 | 3 / 7 | 3 / 7 | 3 / 7 |
| `v Integer = if (n == 0) pair() else other()` (compiled) | compiles | compiles | compiles | refused | refused | refused |
| the same untyped; in a class's function; in a lambda; at file level; from a guard (compiled) | compiles | compiles | compiles | refused | refused | refused |
| `v Integer = if (n == 0) one() else 2`; `a, b = if (n == 0) pair() else other()` (compiled) | compiles | compiles | compiles | compiles | compiles | compiles |
| every other shape in this ticket's tables (`forwarded_reply.test.js`, 13 steps of shapes) | — | — | — | pass | pass | pass |

Not probed: a call on an instance (`DotCallExpr`) gets no `replyShape` (codegen reads none there);
the matrix (`report:shapes`) was not rerun: generated code is unchanged but for the lambdas the
Gate names, and the full suite runs.
