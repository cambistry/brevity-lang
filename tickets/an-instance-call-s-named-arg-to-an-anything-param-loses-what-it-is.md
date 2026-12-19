---
created: 2026-12-19
commit: https://github.com/cambistry/brevity-lang/compare/main...t/an-instance-call-s-named-arg-to-an-anything-param-loses-what-it-is
---
# An instance call's named arg to an `Anything` param loses what it is

Follow-up of `a-function-value-or-tuple-given-to-an-instance-s-anything-param` (accepted
2026-12-19, at 488d6f78). That branch holds each *positional* arg to an `Anything` or union param
as what it is (erlang `erlInstanceCallArg`, rust `instancePayload`/`rustInstanceDynArg`); a named
one isn't, on `main` (e3078268) and that branch alike.

```brevity
Box2 = *{
  n *Anything = 0
  @keep! = (x Anything) -> { n <- x }
  @keepN! = (x: Anything) -> { n <- x }
  @get = { return n }
}
g = (k Integer) -> k + 1
mk = () -> (a: 1, b: "x")
@namedFn = {
  b = Box2()
  b.keepN!(x: &g)
  return b.get()
}
@forwarded = {
  b = Box2()
  b.keep!(mk())
  return b.get()
}
```

| op | js | erlang | rust |
|---|---|---|---|
| `namedFn` | `#<:~g>`, its `%f` tag | `re: '\#<:~g>', ty: 'Text'` | the same as erlang |
| `forwarded` | `ex: "'a': the destructure got 0 values for 1"` | the same as js | `{ a: 1, b: 'x' }` (`main`: `null`) |

`mk()` standing as the one arg passes its reply's tuple on as the call's args (a reply is a tuple
as a call's args are), so `keep!` is given `a:` and `b:`, not `x`: js and erlang. Rust's tuple
path (`heldTy(node) === 'Tuple'` in `rustInstanceDynArg`) takes the call for a value.

## Want

- A named arg to an `Anything` or union param held as what it is, as a positional one is:
  `namedFn` replies `#<:~g>` with its `%f` tag, every target.
- Rust forwards a call's reply as the args, as js and erlang do: `forwarded` answers as there.
- Runtime tests on every target.

## Done

- **A named arg:** erlang's instance-call args (`erlInstanceCallArg`) and rust's
  (`instancePayload`) held only a positional arg to an `Anything` or union param as what it is.
  The one-arg rule is split out (`erlDynArgOf`; rust `rustInstanceDynArg`/`rustDynArgOf` take the
  param by a named arg's key or a positional's index) and used for named args too. js was right.
- **The forward (the Want's second item): filed, not done here.** The arg check counts a call
  alone in the parens as one positional, while js and erlang pass its reply on as the args and
  rust holds it as one value. Making rust forward alone leaves the check refusing a forward that
  fits, and a misfit replying differently per target. Filed:
  `a-call-s-reply-as-an-instance-call-s-one-arg-is-checked-as-one-value-but-passed-on-as-the-args`
  (To Do), the check and every target together.

Test: `__tests__/values/values_describe_themselves.test.js`, "a named arg to an instance's Anything
param: a function value and a Tuple", every target.

### Probed

| Shape | `main` erlang / rust | branch, every target |
|---|---|---|
| `b.keepN!(x: &g)` | the address as Text (`#<:~g>`, `ty: 'Text'`) | `#<:~g>`, its `%f` tag |
| `b.keepN!(x: (a: 1, b: "x"))` | not probed on main | `{ a: 1, b: 'x' }` |
| a positional (the parent's tests) | pass | unchanged |
| `b.keep!(mk())`, `b.keepN!(mx())` | differ per target; refused | filed |
