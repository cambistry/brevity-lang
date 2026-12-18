---
created: 2026-12-16
---
# An overload that reads its function's names is no value

Follow-up of `overloads-are-tuples-b-the-semantics`. A group in a body is lifted to a hidden
overload of the actor, and the names of the function it reads go along as leading args where it's
called. Used as a value, it has no such call, so it's refused:

```brevity
@go = (n Integer) -> {
  g = ((x Integer) -> x + n, else -> -1)
  h = &g      \ The overload 'g' reads 'n' of the function it's in, so it's called where it's bound, not passed as a value
  return h(1)
}
```

A lambda that reads its function's names is a value (a closure); an overload in parens should be
one too, by the same means.

## Work

- An overload in parens that reads its function's names is a value: bound, passed, replied.
- Runtime tests on every target.

## Blocked

A question of mechanism and scope (2026-12-18): this needs new plumbing on every target, more
than the ticket reads as.

What's there. A lambda that reads its function's names is a closure: where it's bound, each
target stores the names (js `this.#_cap__lambda_0_n = n`), and its arm (`@0`) reads them there.
An overload in parens is lifted to an actor function, `__clausesN`, that takes those names as
leading args (`settleClauseCalls`, src/parser.js), so only a call where it's bound can pass them.
Nothing lets a value call reach it with them: piping a rest param into the group passes the tuple
as one arg (`w = (...a) -> a |> ((x Integer, y Integer) -> …, …)`, `w(1, 2)` takes `else` on js;
erlang and rust don't build it), and no call spreads a rest param (`two(...xs)` is refused, by
design: src/spread_reads.js).

Options:
- A. Capture cells: where the overload is bound, each name it reads is stored in a hidden cell,
  and its clauses read the cell, as a closure's arm reads its stored names. Front end only, every
  target at once; a handler that isn't a writer then writes a compiler cell, which the write rules
  must allow for those cells alone.
- B. A forwarding closure: `g` as a value is `(...a) -> __clausesN(n, ...a)`, a compiler-only
  spread of a rest param into a call (no source form). A new arg form on each target's own-call
  codegen (js `[[n, ...a.positional], …]` with its tags, erlang `bv_args_([N] ++ A_pos, A_named)`,
  rust the same), and typing and arity checks taught to let it through.
- C. Closure arms: each clause emitted as an arm under one lambda address, tried in order as an
  overload's clauses are (js's arms already test their types). The most faithful to "by the same
  means", and the largest: each target's lambda lifting taught to take a group.

Leaning B: no language change, no write-rule exemption, and the closure is an ordinary lambda.

Done: nothing on the branch (`t/an-overload-that-reads-its-function-s-names-is-no-value`, at
`main`). Next, once answered: build it, runtime tests on every target (bound, passed to a function
taking a function, replied), the self-review's Probed table, ready with the full suite.
