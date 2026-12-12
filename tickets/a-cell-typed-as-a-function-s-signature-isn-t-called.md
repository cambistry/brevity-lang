---
created: 2026-12-09
---
# A cell typed as a function's signature isn't called

Found probing `a-lambda-given-to-an-instance-other-than-as-a-call-s-arg` (2026-12-09). On `main`
(795d48d2) and that branch alike.

```brevity
h *() -> (Integer) = () -> 0
@keep! = (n Integer) -> { h <- () -> n + 3 }
@later = { return h() }
```

`later` should reply `0`, then `13` after `keep!` with `10`. Js replies `ex: { later: 'error' }`
(the cell's value is called as a js function, `(this.#b_h)(…)`); erlang doesn't compile (a syntax
error at the call); rust doesn't build. A cell typed `*Function` works
(`functions/lambda_value.test.js`), and so does a lambda held in a term's field in a cell
(`h *H`, `h.fn()`) on js and erlang.

Done when: the shape replies on every target, with a runtime test; also in a class.

## Reply-shape rows

Its cases are rows of the reply-shape matrix (`__tests__/types/reply_shapes.js`, `npm run report:shapes`), by name:
- `a call of a cell typed as a function's signature`
- `program: a call of a cell typed as a function's signature, after a write`
