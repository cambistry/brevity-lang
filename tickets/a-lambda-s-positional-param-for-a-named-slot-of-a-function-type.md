---
created: 2026-12-19
---
# Decide: a lambda's positional param given for a named slot of a function type

From `a-lambda-passed-as-an-arg-is-not-checked-against-its-param` (2026-12-19).

Today: a function type may name its params, `(s: Signal) => .`; a lambda given for it writes them
positional:

```brevity
term Signal(code: Integer)
term Tap((s: Signal) => ., label: Text)
@make = () -> p: Tap((s) -> { use: Integer = s.code . }, label: "x")
```

The tests take it (`__tests__/types/lambda_param_inference.test.js`, "infers from a positional
callback field too"), and a field of that type is called positionally
(`__tests__/types/bang_name_enforcement.test.js`, `p.onpress!(sig)`). The typing pass hints a
lambda's params from the slot's by index (src/typing.js `arg`), and that ticket's arg check
judges a lambda against the slot's profile by position, the slot's names aside, to match.

Expect: not decided.

Decide: whether a name in a function type's params is a named param (then `(s)` fits only by name,
and the call is `p.onpress!(s: sig)`), or a label on a positional one.
