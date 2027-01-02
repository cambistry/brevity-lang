---
created: 2027-01-01
after: fix-a-remote-overload-s-call-is-typed-by-every-profile-s-reply
---
# Fix: a destructured op's call waits by where it stands, not by whether it replies

Found fixing `fix-a-destructured-op-called-in-a-lambda-errors-on-rust`; `main` has all of it too.

Problem: an op destructured from its use (`use :fi = "/s"`, `use :note. = "/s"`), with `/s`'s document
`{ public: { fi: [{ args: ['Integer'], re: ['Integer'], writes: false }], 'note.': [{ args: ['Integer'], writes: true, noReply: true }] } }`,
`fi` answered `5` for `4`:

```brevity
dbl = (k Integer) -> k * 2
@op = (n Integer) -> fi(n) + 1
@lamOp = (n Integer) -> {
  w = () -> fi(n) + 1
  return w()
}
@branch = (n Integer) -> if (n > 0) fi(n) else 0
@arg = (n Integer) -> dbl(fi(n))
@silent! = (n Integer) -> {
  note.(n)
  return 1
}
```

| | js | erlang | rust |
|---|---|---|---|
| `op` (6) | error | error | error |
| `lamOp` (6) | error | error | error |
| `branch` (5) | error | error | 5 |
| `arg` (10) | error | error | 10 |
| `silent!` (1) | hangs | 1 | 1 |

A bind of the call (`v = fi(n)`) and a reply of it alone (`@a = (n Integer) -> fi(n)`) reply right on
every target. In an expression the call isn't waited for, or its reply isn't read as its one value:
- js: `this.#send(…)` is a promise, awaited only by a bind (src/codegen/javascript/expressions.js, the
  `expr.to?.dep` arm), and a silent op's is awaited there.
- erlang: the call sends and gives `ok` (`isMemberCall` in `genExpr`, src/codegen/erlang/expressions.js).
- rust: the call is waited for (`fix-a-destructured-op-called-in-a-lambda-errors-on-rust`), but an
  operand reads the raw awaited reply, not its one value. A bind declared a Tuple (the `as` check's
  `asraw` bind, `(Integer)`) needs it raw, so the expression can't take its one value alone.

It comes after `fix-a-remote-overload-s-call-is-typed-by-every-profile-s-reply`, which gives a member
call's reply its type's tag (`replyAs`) and has erlang read a bind's by it.

Expect: on every target, a destructured op's call waits for its reply unless it's silent (`note.`) or
launched, as a dotted call does, and where one value is taken it's that reply's one value, read by its
tag: the replies in the table's heads.
