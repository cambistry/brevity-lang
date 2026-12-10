---
created: 2026-12-09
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
