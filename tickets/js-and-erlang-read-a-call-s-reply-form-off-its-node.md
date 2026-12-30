---
created: 2026-12-30
---
# js and erlang should read whether a call gives its whole reply off its node

Follow-up of `a-call-isn-t-its-value-as-an-arg-an-operand-or-a-branch`, which put a call standing as
one value under an `as` in the front end (src/as_check.js) and replaced rust's `WAITED_REPLY` with the
call's `to`. The js and erlang counterparts of `rust-reads-a-reply-s-form-off-its-node`.

Today: js and erlang still decide whether a call's code gives its whole reply by its generated text:
- js: `genValue` (`/^(BvObject\.pack\(|\(typeof |await \()/`), `isSendCode`, the `AsExpr` arm reading
  `isSendCode(inner)` for a member call (src/codegen/javascript/expressions.js).
- erlang: `genExprScalar` and `erlCondValue` (`self_send(` in the code), `erlListOf`, the
  `bv_object_one` wraps by `self_send(` patterns (src/codegen/erlang/expressions.js).

Expect: each reads it off the node: the front end's `as` on a call taken as one value, the send-operand
mark (src/codegen/send_operands.js), a call's `to`. What the node can't say is recorded where its code
is made, as rust's `ONE_TAKEN` is.

## Gate

Generated code unchanged over the corpus and the reply-shape matrix, or each change a row turned
right.
