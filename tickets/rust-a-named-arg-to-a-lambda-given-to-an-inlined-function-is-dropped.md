---
created: 2026-12-09
---
# Rust: a named arg to a lambda given to an inlined function is dropped

Found working `rust-a-lambda-s-own-rest-param-doesn-t-build` (2026-12-09).

```brevity
apply = (f (Integer, k: Integer) -> (Integer)) -> { return f(1, k: 2) }
@r = { return apply((x Integer, k: Integer) -> { return x + k }) }
```

js and erlang reply `3`; rust replies `ex: error`. A function given a lambda is inlined at its call
(`handleTypedAssign_ActorFnCall`), and a call of the lambda inside it binds the lambda's params
from its positional args only (`genExprResolvingFunctions`: `expr.args.filter(a => a.type !==
'NamedArgsBag')`, then by position), so `k` gets the next positional, none. That branch makes a
call through a function value carry its named args (`callFnCode`'s payload); the inlined path still
drops them, silently. A test on every target.

## Reply-shape rows

Its cases are rows of the reply-shape matrix (`__tests__/types/reply_shapes.js`, `npm run report:shapes`), by name:
- `a named arg to a lambda given to a function`
