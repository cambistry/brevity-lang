---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-lambda-s-local-function-called-as-its-value
---
# Rust: a lambda's local function called as its value

Found readying `rust-reply-shapes-that-don-t-build` (2026-12-09). On that branch and on `main`.

```brevity
@a = {
  w = () -> {
    q = () -> 4
    q()
  }
  return w()
}
```

js and erlang reply `4`. Rust doesn't build: `cannot find value 'q'`. The handler precomputes
`w()` by inlining `w`'s body into its own (`_pvfn_0 = … call_fn_at(…, &q, …)`), and that body
reads `w`'s local `q`, which is bound only in `w`'s own arm. A test on every target.

## Reply-shape rows

Its cases are rows of the reply-shape matrix (`__tests__/types/reply_shapes.js`, `npm run report:shapes`), by name:
- `a lambda's local function called as its value`

## Done

On `t/rust-a-lambda-s-local-function-called-as-its-value`.

- Two places generated `w`'s value without `w`'s own binds (src/codegen/rust/handlers.js):
  - The handler generated a call of a param-less local function in place, as its last value
    alone, dropping the statements before it (`q = () -> 4`). A function whose body binds a name
    of its own (`bindsLocals`) isn't generated in place: its call goes through its value, as any
    other's.
  - A lambda's arm generates its value after its statements (`lambdaValueLine`), as a handler's
    tail is generated, but its local function was bound only for a call the inliner takes. Its
    tail is the arm's `tailValue`, as a handler's is, so a local function it calls is bound.
- Test on every target, `functions/lambda_value.test.js`: a lambda's local function called as its
  value (`4`), returned (`5`), and one reading the lambda's param and the handler's (`11`).

### Probed

| Shape | `main` js / erlang / rust | branch js / erlang / rust |
|---|---|---|
| `w = () -> { q = () -> 4; q() }`, `w()` (ticket) | `4` / `4` / doesn't build | `4`, all |
| the same, `return q()` | `5` / `5` / doesn't build | `5`, all |
| `w = (m Integer) -> { q = (j Integer) -> j + m; return q(n) }`, `w(1)` | `11` / `11` / doesn't build | `11`, all |
