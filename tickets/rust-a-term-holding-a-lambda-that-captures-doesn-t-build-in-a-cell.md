---
created: 2026-12-09
---
# Rust: a term holding a lambda that captures doesn't build, set in a cell

Found probing `a-lambda-given-to-an-instance-other-than-as-a-call-s-arg` (2026-12-09). On `main`
(795d48d2) and that branch alike.

```brevity
term H(fn: () -> (Integer))
h *H = H(fn: () -> 0)
@keep! = (n Integer) -> { h <- H(fn: () -> n + 3) }
@later = { return h.fn() }
```

Js and erlang reply `0`, then `13` after `keep!` with `10`. Rust doesn't build: "cannot find
value `n` in this scope" and "cannot borrow `self.state` as mutable more than once". The same
held in an instance's cell, given the lambda from outside (`h <- H(fn: f)`), builds and replies
(`functions/lambda_value.test.js`).

Done when: the shape replies on rust, with a runtime test on every target.

## Reply-shape rows

Its cases are rows of the reply-shape matrix (`__tests__/types/reply_shapes.js`, `npm run report:shapes`), by name:
- `a call of a term's lambda field in a cell`
- `program: a call of a term's capturing lambda field in a cell, after a write`
