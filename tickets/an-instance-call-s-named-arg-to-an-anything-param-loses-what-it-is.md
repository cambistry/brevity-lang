---
created: 2026-12-19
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

## Blocked

Waits on `a-function-value-or-tuple-given-to-an-instance-s-anything-param` landing (Accepted, not
yet on `main`): this extends that branch's handling of a positional arg (`erlInstanceCallArg`,
`instancePayload`, `rustInstanceDynArg`) to a named one. Nothing done yet; once it lands, branch
from `main` and start from the source above.
