---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-cell-typed-as-a-function-s-signature-isn-t-called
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

## Done

On `t/a-cell-typed-as-a-function-s-signature-isn-t-called`, from `main` e3078268 (`js-a-lambda-held-in-a-cell-called-errors` landed: js's half).

- Rust: a lambda written into a cell (`h <- () -> n + 3`) registered its arm with no captures and
  stored nothing, so its arm read `n` bare and didn't build. The write takes the lambda's value as
  any lambda written as a value does: its address, its captures stored first
  (`rustLambdaWireRef`, src/codegen/rust/statements.js).
- Test, `functions/lambda_value.test.js`, "a call through a cell typed as a function's
  signature, first and after a write capturing a name": `0`, then `13`; every target.
- **In a class:** left to `erlang-and-rust-a-lambda-held-in-a-class-s-cell-answers-wrong` (Exterminate), as this ticket allowed. Erlang's half is one line
  (a cell's call in a class goes to the file's `self_send`, so the file's `@0` answers: written
  on that ticket); rust's isn't (the class's cell lambda gets no arm in the class's dispatch).

### Probed

| Shape | `main` (e3078268) js / erlang / rust | branch js / erlang / rust |
|---|---|---|
| file: `h()`, then `keep!(10)`, `h()` (ticket) | `0`, `13` / `0`, `13` / doesn't build | `0`, `13`, all |
| a class's `k *() -> (Integer)`, `k()`, then written, `k()` | `1`, `14` / `0` (the file's), the same / `ex: error` | the same as `main`: `erlang-and-rust-a-lambda-held-in-a-class-s-cell-answers-wrong` |
