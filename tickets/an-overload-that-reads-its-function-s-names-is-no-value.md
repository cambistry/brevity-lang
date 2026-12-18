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

## Decision (the user, 2026-12-18): A, captures

An overload in parens that reads its function's names captures them as a lambda does: where it's
bound, each name it reads is stored for it (as each target stores a closure's, js
`this.#_cap__lambda_0_n`), and its clauses read the stored value. A capture is not a write: the
function binding it needs no `!` or `.`, and the write rules never see it (built as a capture,
not as a cell write). As a value it is the lifted overload's address, as a capture-free one's is
(`&__clausesN`), called from anywhere.

Shared with lambdas, not added: a closure's captures are one slot per closure on the actor, so a
second binding's values replace the first's for a value of it still held. That is a bug of its own,
`closures-from-one-site-share-their-captures` (Exterminate, the user, 2026-12-18: spun off, high
priority); this ticket builds on the mechanism as it is, and that fix reaches both.

The options weighed (B, a forwarding closure with a compiler-only spread of a rest param; C, the
clauses as closure arms under one address) and the probes behind them: this section's history.

Done: nothing on the branch (`t/an-overload-that-reads-its-function-s-names-is-no-value`, at
`main`). Next: build it (`settleClauseCalls`, src/parser.js: the captured names stored where the
group is bound, the clauses reading them, `asValue` giving the address); runtime tests on every
target (bound, passed to a function taking a function, replied; called after the function that
bound it has replied); the design into `notes/overloads-are-tuples-2026-12-15.md`; the Probed
table; the full suite.
