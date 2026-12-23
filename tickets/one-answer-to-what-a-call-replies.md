---
created: 2026-12-09
depends_on: validate-s-body-checks-read-ty, the-tree-contract-and-its-check
assigned: Chriss-Mac-mini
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


## Blocked (2026-12-09)

Waits on `one-lookup-for-a-receiver-s-class` (in Review), its sibling: that branch rewrites the
functions this one would make the one answer from (src/validate.js `resolveCall`, which takes a
receiver expression and a union's classes; `forwardFrom`, given a scope, a lambda local's forwards
included; `callReturns`, merging a union's methods as paths). Started from `main`, the two would
rewrite the same code apart. Nothing done. Next, once it lands: branch from `main`, survey the
askers listed above against the code as it then is.

## Tests (notes/front-end-tests-2026-12-22.md)

- The rule this ticket lowers is tested in `front`, against the tree's contract: the fields it adds
  to the contract (`the-tree-contract-and-its-check`) each with a `front` test, its refusals there.
- Its end-to-end tests narrowed to rendering cases: one per node kind and field value, per target,
  built from source. A shape that only re-checks the rule in a target is dropped once `front` holds it.
