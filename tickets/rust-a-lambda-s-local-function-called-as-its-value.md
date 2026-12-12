---
created: 2026-12-09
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
