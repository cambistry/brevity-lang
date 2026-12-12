---
created: 2026-12-09
---
# A private function passed by name to an instance errors on erlang and rust

Found reviewing `a-function-value-passed-to-a-class-s-function-errors` (2026-12-09); on `main`
(0a644a70) and that branch (462e438c) alike.

```brevity
K = *{
  @f = (f () -> (Integer)) -> { return f() }
}
k = K()
helper = () : Integer -> { return 14 }
@byFnName = { return k.f(&helper) }
```

Js replies `14`. Erlang and rust reply `ex: { byFnName: 'error' }`. A local lambda by name
(`g = () -> 5`, `k.f(&g)`) replies on every target on the branch: only a file-level function
fails. Its address is presumably not one the instance's call translates (`bv_fn_down_`,
`bv_fn_down`: a lambda's arm), so it reaches the instance as `#<:helper>`.

Done when: the shape replies `14` on every target, with a runtime test; also from a class's
function passing its own private function.

## Reply-shape rows

Its cases are rows of the reply-shape matrix (`__tests__/types/reply_shapes.js`, `npm run report:shapes`), by name:
- `a private function passed by name to an instance`
