---
created: 2026-12-16
commit: https://github.com/cambistry/brevity-lang/compare/main...t/an-overload-that-reads-its-function-s-names-is-no-value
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

## Done

On `t/an-overload-that-reads-its-function-s-names-is-no-value`.

- Decision A built (`settleClauseCalls`, src/parser.js): a group bound in a body and read other
  than called after it's bound (`&g`, `h = g`) is lifted with its captured names in cells of the
  actor's (`__clausesN_<name>`, typed as the name is, declared with no first value); where it's
  bound, each is stored (a `SetStatement` marked `capture`); its clauses read the cells; its calls
  pass no leading args; `&g` is the lifted function's address. A group only called keeps the
  leading args.
- A capture is no write (src/effects.js): the function binding the group needs no `!`.
- Rust: a cell declared with no first value (`n *Integer`) crashed codegen (on `main` too); it
  holds none until it's set (src/codegen/rust/program.js).
- The rule in `notes/overloads-are-tuples-2026-12-15.md` ("One that reads its function's names is a
  closure").
- Tests on every target, `functions/clause_lists.test.js`: bound and called through it (`11`),
  passed to a function (`20`), called directly (`15`).
- Filed (Exterminate): `a-cell-with-no-first-value-after-another-line-isn-t-declared`,
  `a-group-s-address-from-outside-is-unhandled`,
  `a-closure-s-signature-tags-a-captured-name-s-type-as-anything` (all on `main` too). Kept by an
  instance and called later: added to `a-private-function-passed-by-name-to-an-instance-errors-on-erlang-and-rust`
  (a capture-free group fails the same, `main` too).

### Probed

| Shape | `main` js / erlang / rust | branch js / erlang / rust |
|---|---|---|
| `g = ((x Integer) -> x + n, else -> -1)`, `h = &g`, `h(1)` (ticket) | refused, all | `11`, all |
| `applyTwo(&g)`, `g` reading `n` | refused, all | `20`, all |
| `g(5)` directly | `15`, all | `15`, all |
| `return &g` | refused, all | its address, `%f` tag (`re: Anything` for the reading clause, as a lambda's: filed) |
| its address sent to from outside | (capture-free) unhandled, all | the same (filed) |
| kept by an instance, called later | (capture-free) `ex: error` / sent bare / sent bare | the same (added to the private-function ticket) |
| `n *Integer` (no first value) on rust | codegen crash | compiles, holds what's set (`4`) |
