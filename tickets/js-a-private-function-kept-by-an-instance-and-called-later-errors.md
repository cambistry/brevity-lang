---
created: 2026-12-19
---
# js: a private function kept by an instance and called later errors

Follow-up of `a-private-function-passed-by-name-to-an-instance-errors-on-erlang-and-rust`
(accepted 2026-12-19). Its branch (f8bc024d) passes a private function down and fixes an
overload's value kept by the instance; a plain private function kept the same way still fails on
js (on `main` e3078268 too). Erlang and rust reply `10`.

```brevity
term H(fn: (Integer) -> (Integer))
K = *{
  held *H = H(fn: (x Integer) -> 0)
  helper = () -> 99
  @f = (f () -> (Integer)) -> { return f() }
  @keep! = (f (Integer) -> (Integer)) -> { held <- H(fn: f) }
  @later = (n Integer) -> { return held.fn(n) }
}
k = K()
helper = () : Integer -> { return 14 }
twice = (n Integer) -> n * 2
@byName = { return k.f(&helper) }
@keepIt! = { k.keep!(&twice) }
@callKept = { return k.later(5) }
```

`keepIt!`, then `callKept`: js `ex: { callKept: 'error' }`; erlang, rust `10`.

## Want

- `callKept` replies `10` on js, with a runtime test on every target.
- A test that a private function of ours passed by name reaches ours, not the instance's of the
  same name: `byName` replies `14`, though `K` has its own `helper` (`main`'s erlang replied `99`).

## Blocked

Waits on `a-private-function-passed-by-name-to-an-instance-errors-on-erlang-and-rust` landing
(Accepted, not yet on `main`). Its branch already has the second Want's test (`byFnName` replies
`14`, `__tests__/functions/lambda_value.test.js`, "a lambda passed to an instance") and a kept
overload's, in the describe this one's test joins, and it changes `src/codegen/javascript/classes.js`.
Nothing done yet; once it lands, branch from `main`, add a plain private function kept and called
later beside its `Keeper` case, and fix js.
