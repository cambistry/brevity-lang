---
created: 2026-12-19
commit: https://github.com/cambistry/brevity-lang/compare/main...t/js-a-private-function-kept-by-an-instance-and-called-later-errors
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

## Done

- **Down:** js's table of the actor's arms by address (`armsJs`, src/codegen/javascript/classes.js),
  which `#_downArgs` reads to write a function of ours as the instance sees it (`#<..:~twice>`),
  held only its lambdas. Its private functions are rows too (`ownFnArms`, as erlang and rust take
  them), so `&twice` goes down as one of ours, and `held.fn(5)` in the instance comes back up to
  us: `10`.
- **Up:** with that, a private function given to an instance's `Anything` param and replied back
  (`values_describe_themselves`, `dFn`) came back as `#<..:~g>`: a function value (`_bvFn`) passed
  through `#_fnUp` and `#childSend`'s `mine` as it was, only an address string was rewritten. A
  function value takes our address again too.

Test: `__tests__/functions/lambda_value.test.js`, "a private function by name; an overload kept by
the instance and called later, one capturing a name of ours, and a plain private function", every
target: `keptPlain!`, then `later(5)` `10`. The second Want (`byName` `14`) is that test's first
step, from the parent.

### Probed

| Shape | `main` js / erlang / rust | branch, every target |
|---|---|---|
| the ticket's: `keep!(&twice)`, then `later(5)` | `ex: error` / `10` / `10` | `10` |
| `k.f(&helper)`, ours by name beside the instance's own `helper` | `14` | `14` |
| an overload kept and called later (the parent's) | pass | unchanged |
| `&g` given to `Anything`, launched and called, replied back (`dFn`, `kFn`) | `#<:~g>` | `#<:~g>` |
| the rest of the suite | | full js green |
