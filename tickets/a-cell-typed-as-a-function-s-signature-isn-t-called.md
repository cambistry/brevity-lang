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

## Blocked

Waits on `js-a-lambda-held-in-a-cell-called-errors` (Review) landing: its js fix (a call through
a cell takes the function-value path) is this ticket's js half, and this ticket's test needs it.

Probed (2026-12-18), the ticket's shape and the same in a class (`k *() -> (Integer)`, `k <- () ->
n + 4`):

| | `main` (2bfac507) | that branch |
|---|---|---|
| js | every call `ex: error` | `0`, then `13`; the class `1`, then `14` |
| erlang | `0`, then `13`; the class `0`, then `ex: error` | the same |
| rust | doesn't build | doesn't build: `cannot find value 'n'` (the write `h <- () -> n + 3` takes the lambda's body as the value, as that branch's cell declaration did) |

Next, once it lands: rust's write of a lambda into a cell (`SetStatement`, a `Function` value) as
its address, `rustLambdaWireRef`, as that branch does for a cell's declaration; a runtime test on
every target (the ticket's shape). The class half is
`erlang-and-rust-a-lambda-held-in-a-class-s-cell-answers-wrong` (Exterminate): its fix done there,
or this ticket takes it, whichever is worked first.
