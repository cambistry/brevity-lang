---
created: 2027-01-01
after: fix-a-remote-overload-s-call-is-typed-by-every-profile-s-reply
---
# Fix: a destructured op's call used as a value isn't waited for on erlang

Found fixing `fix-a-destructured-op-called-in-a-lambda-errors-on-rust`; `main` has it too.

Problem: an op destructured from its use, called where its value is an operand:

```brevity
use :fi = "/s"
@bareOp = (n Integer) -> fi(n) + 1
@operand = (n Integer) -> {
  w = () -> fi(n) + 1
  return w()
}
```

with `/s`'s document `{ public: { fi: [{ args: ['Integer'], re: ['Integer'], writes: false }] } }`, on
erlang, the call sends and gives `ok` without waiting (`isMemberCall` in `genExpr`,
src/codegen/erlang/expressions.js), so the handler computes `ok + 1` and fails. A bind of the call
(`v = fi(n)`) waits, by `genErlMemberCallAwait`.

It comes after `fix-a-remote-overload-s-call-is-typed-by-every-profile-s-reply`, which gives a member
call's reply its type's tag (`replyAs`) and has erlang read a bind's by it. The expression path reads
by the same tag.

Expect: both reply `6` for `4`, answered `5`, on every target. The call is waited for unless it's
silent (`note.`) or launched, as a dotted call is.
