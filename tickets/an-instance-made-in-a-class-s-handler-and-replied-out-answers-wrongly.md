---
created: 2026-12-22
commit: https://github.com/cambistry/brevity-lang/compare/main...t/an-instance-made-in-a-class-s-handler-and-replied-out-answers-wrongly
---
# Fix: an instance made in a class's handler and replied out answers wrongly

Found probing
`an-actor-literal-after-an-arrow-in-a-local-function-an-arg-a-return-or-an-if-doesn-t-parse`; on
`main` as on that branch.

Problem:

```brevity
Outer = (k Integer) -> *{
  inner = (k Integer, j Integer) -> *{ @get = { k + j } }
  @make = (j Integer) -> { return inner(k, j) }
}
@n2 = (k Integer) -> { Outer(k).make(1).get() }   \ expect 41, given 40
```

`n2` with 40: js `ex: { n2: 'error' }`, rust `re: 0` (erlang not probed). Called where it's made
(`twice = inner(k, j); return twice.get()`) it's right.

## Expect

- `n2` replies 41 on every target, a runtime test. Check against
  `an-inner-actor-names-the-actor-around-it-by-its-root-path` (in Review): the inner instance's
  address as replied out of `Outer`'s instance.

## Rechecked (2026-12-29, `main` 6e6837d42)

`main`: js an error, rust `0`, erlang `41`, right. The one bug of its group that is js's and rust's and not
erlang's, so it's kept as it is.

## Done

On `t/a-held-actor-is-reached-wherever-it-is-held`, this child's commit.

A call on the reply of a call on an instance (`Outer(k).make(1).get()`) took the inner reply as its
receiver un-waited (js) or whole (rust, `[handle]`, read as instance 0, so `0`). Each takes the reply's
one value, as a bind of it does:

1. **js** (src/codegen/javascript/expressions.js): the receiver, a call, is waited for and its one value
   taken (`awaitSendValue`); and `#childSendChain`, the reply's promise as `#childSend` is, is send code
   (`isSendCode`), so a sum waits for it (`o.make(2).get() + 1` was an error).
2. **rust** (src/codegen/rust/expressions.js, the call on an instance of a class that runs as a process):
   a receiver that is an instance's packed reply is taken as its one value.

| | js | erlang | rust |
|---|---|---|---|
| `Outer(40).make(1).get()` | `41` | `41` | `41` |
| bound first | `41` | `41` | `41` |
| `o.make(2).get() + 1` | `43` | `43` | `43` |

Tests: `__tests__/classes/instance_made_in_a_handler.test.js`, every target.
