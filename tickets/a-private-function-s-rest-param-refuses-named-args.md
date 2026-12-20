---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-private-function-s-rest-param-refuses-named-args
---
# A private function's rest param refuses named args

Found working `a-rest-param-replied-whole` (2026-12-09). On `main` 0488280b.

```brevity
passOn = (...xs) -> { return xs }
@r = { return passOn(1, k: "y") }
```

is refused: "'passOn()' call doesn't match any function signature: (Anything*). Got 1 positional,
named: k." A handler's rest param takes the args whole, named ones too (`genRustDestructureParams`:
"with none, a rest takes named ones too"; js and erlang alike), so a message to `@passOn` with
`k: "y"` replies it. The call's arity check (src/validate.js, `clauseArity`) counts a rest as
positional only. Want: a rest takes named args at a call as it does from a message, on every
target, with a test.

## Done

- `clauseAccepts` (`src/validate.js`): a positional rest with no other params takes any named
  args, as a handler's rest does from a message (`genRustDestructureParams`: "with none, a rest
  takes named ones too"). With params before it the call is refused as on `main`: what that rest
  holds is `a-rest-param-after-another-param`'s, and a handler's already takes named args past
  its params (`rest_param_after_param.test.js`), so this ticket leaves it to that one.
- Tests, `__tests__/functions/rest_param_whole.test.js`, every target: a private function's rest
  given named args beside positional ones, only named, and a lambda's; a class's function given a
  named arg.

### Probed

Compiled on js, erlang and rust, `main` (origin/main 165220cf9) beside the branch; the branch's
compiling rows run on js, erlang, rust and browser in the test, except row 3.

| shape | main (all three) | branch (all three) |
|---|---|---|
| `passOn(1, k: "y")`, replied | refused | compiles; `[1, { k: 'y' }]` |
| `passOn(k: "y")`, only named | refused | compiles; `{ k: 'y', … }` |
| `v = passOn(1, k: "y"); return v`, untyped bind | refused | compiles; erlang and rust right, js replies the arg pack |
| a class's `Bx().all(1, k: "z")` | compiles | compiles; `[1, { k: 'z' }]` |
| a lambda's rest, `f(x, k: "w")` | compiles | compiles; `[5, { k: 'w' }]` |
| a rest after a param, `after(1, k: "y")` | refused | refused (left to `a-rest-param-after-another-param`) |
| no rest, `fixed(1, k: "y")` | refused | refused |

Row 3 fails on js on `main` too, with positional args only (`v = allOf(x, "y")`): filed as
`js-a-private-function-s-rest-tuple-bound-to-a-name-goes-out-as-its-pack`, the case in its Want.
Not probed: a handler's (`@`) call with named args to its own private rest function from a guard
(`if … { return … }`).
