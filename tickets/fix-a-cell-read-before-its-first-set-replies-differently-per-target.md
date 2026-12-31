---
created: 2026-12-20
blocked: design
---
# Fix: a cell read before its first set replies differently per target

Found probing `rust-a-class-s-cell-with-no-first-value-crashes-codegen` (2026-12-20), on `main`
(c9632018f) and that branch alike.

Problem: the reply to `peek` differs per target:

```brevity
n *Integer
@peek = { return n }
```

The same in a class (`Peek = () -> *{ n *Integer; @get = { return n } }`, read through an
instance).

| target | reply to `peek` |
|---|---|
| js | `{ id, ty: 'Integer', to }`, no `re` |
| erlang | `{ id, re: null, ty: 'Integer', to }` |
| rust | `{ id, re: null, ty: 'Integer', to }` |

Each tags a value that isn't there `Integer` (notes/every-name-is-typed-2026-12-08.md), and js
and the others disagree on whether `re` is sent.

Expect: one answer on every target, with a runtime test on each. Which one is not decided.

Decide: what a cell declared with no first value holds before its first set, given
notes/nullable-reads-2026-12-04.md: a read typed `Integer?` (replied `re: null, ty: 'Integer?'`,
or as that note's nullable replies are), or a compile error for a read no set reaches, as
`a-split-declaration-skips-its-type-and-order-checks` asks of a plain name declared without a
value.

## Blocked

Needs the user's decision: what a cell declared with no first value gives when it's read before its
first set. Measured on `main` 748ed2e87 with the parent's child 1: `n *Integer` then
`@peek = { return n }` compiles, as does the class form; the plain name `n Integer` read in a handler is
refused ("'n' is read before it's assigned", notes/split-declarations-2026-12-17.md). The cell form is
kept on purpose (`__tests__/classes/cell_with_no_first_value.test.js`: it "holds none until it's set"),
and its set is a handler's, at run time, so no compile-time check can see every read after a set.

- **A.** Its reads are typed `Integer?`: `re: null, ty: 'Integer?'` before the set (as nullable reads
  reply, notes/nullable-reads-2026-12-04.md), the value after; a use of it that takes no null is then
  refused until guarded.
- **B.** A cell no line or handler ever sets is refused; one some handler sets is read as A.
- **C.** A cell needs a first value: `n *Integer` alone is refused, and the form and its test go.

A is my lean: it's the only one that says what the existing form holds, and it's what erlang and rust
send today but for the `?` in `ty`.
