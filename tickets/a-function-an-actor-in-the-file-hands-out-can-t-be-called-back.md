---
created: 2026-12-29
---
# Fix: a function an actor in the file hands out can't be called back

Problem: each value goes out at its right address, and a request to it from outside is `unhandled`, on
every target.

```brevity
Box = () -> *{
  @mk = {
    g = ((x Integer) -> x + 10, else -> 0)
    return &g
  }
}
b = Box()
@boxed = { return b.mk() }

A = actor {
  h = { 5 }
  @give = { return &h }
}
@given = { return A.give() }

use S = "/model/s" as { f (() -> (Integer)) -> (Integer) }
K = () -> *{ @k = () : Integer -> S.f(() -> 9) }
kk = K()
@passed = () : Integer -> kk.k()
```

| | Goes out as | Called back | Expect |
|---|---|---|---|
| `boxed` | `#<:~Box:1:mk:@0>` | `{ '@0': 5 }` | `15` |
| `given` | `#<:~A:~h>` | `~h` | `5` |
| `passed`, an arg to `S` | `#<:~K:1:k:@0>` | `@0` | `9` |

## Expect

- **A request at a root path naming an actor in the file is a call there,** admitted to a lambda's address,
  or to a function whose value has left the file: "a call through the value reaches the function"
  (notes/functions-as-values-2026-11-27.md; notes/a-function-passed-out-is-called-back-2026-12-18.md). The file's own
  are answered so today (`&own`, then `~own`: `6`).
- **Any other naming that actor is unhandled:** a private function never handed out, an address nothing
  answers. Never another function of its name.

Tests: a runtime test of each row on every target, and `passed` through opre.

## Merged from

- `a-request-to-an-instance-s-function-value-runs-the-file-s-lambda`
- `a-lambda-an-instance-hands-out-of-the-file-goes-out-unrooted`
- `a-handed-out-private-function-called-from-outside-the-file-is-unhandled`

Each holds its own history, probes and send-backs. What is listed above was rechecked on `main`
(6e6837d42, 2026-12-29), but where it says otherwise.

## Branches to draw on

Kept for whoever works this (the user, 2026-12-29). They are from before the tree restructure, so likely to
conflict: read them (`git diff main...origin/t/<slug>`) and take what holds, rather than rebasing. They are
deleted when this ticket lands, not before.

| Branch | Commit | Holds |
|---|---|---|
| `t/a-request-to-an-instance-s-function-value-runs-the-file-s-lambda` | `725c1c52f18f` | `__tests__/cam/rooted_requests.test.js`, `src/codegen/erlang/preambles.js`, `src/codegen/erlang/program.js`, `src/codegen/javascript/classes.js`, `src/codegen/rust/handlers.js`, `src/codegen/rust/program.js` |
