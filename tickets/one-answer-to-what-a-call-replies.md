---
created: 2026-12-09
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
