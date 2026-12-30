---
created: 2026-12-29
---
# Fix: a `catch`'s body has less code than a body, on every target

Found working the send-back of `each-target-decides-where-a-body-ends`, which it blocks: that ticket
lowers a silent function's bare `return` to a `catch` its body is (`catch #return { … #return … }`),
so the function's whole body goes through the `catch`'s code.

Problem: each target writes a `catch`'s body with a copy of a body's statement code of its own
(js `genCatchBodyStmt`, erlang `genErlCatchBodyExpr`, rust `genRustCatchBodyStmt`), holding less.

```brevity
n *Integer = 0
g. = { n <- n + 1 }
pair = () -> { return 1, k: 2 }
@rebind. = (k Integer) -> {
  catch #a {
    x = k
    if (k > 9) #a
    x = x + 1
    n <- x
  }
}
@destr. = (c Boolean) -> {
  catch #a {
    if (c) #a
    a, :k = pair()
    n <- a + k
  }
}
@launch. = (c Boolean) -> {
  catch #a {
    if (c) #a
    g...
  }
}
```

On `main` (a2e511fa6), each a new actor, then `n`:

| | js | erlang | rust |
|---|---|---|---|
| `rebind.(3)` | the module doesn't load (`const x` twice) | `n` 0 | the build fails |
| `destr.(false)` | refused ("catch body: unsupported statement DestructureAssign") | refused, the same | refused, the same |
| `launch.(false)` | refused (… LaunchStatement) | refused, the same | refused, the same |

A void `catch`'s last line is read as its value: an `over` written last is refused ("'over' maps each
element to its function's value, and this function may reply '()'"), where in a silent function's
body it's a statement.

Expect: a `catch`'s body is a body: each target writes its lines with the code a body's lines have
(its binds and rebinds, named as the body's are, destructures, launches, guards, writes, loops,
local functions), the label's exit the one thing its own; a void `catch`'s last line a statement.
Each row then replies `n` 4, 3 and 1.

Tests: a runtime test of each row and of the `over`, every target, in `__tests__/keywords/catch.test.js`.
