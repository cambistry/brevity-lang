---
created: 2027-01-01
branch: t/fix-a-destructured-op-called-in-a-lambda-errors-on-rust
---
# Fix: an op destructured from its use, called in a lambda, errors on rust

Found probing `fix-a-remote-overload-s-call-is-typed-by-every-profile-s-reply`; `main` has it too.

Problem:

```brevity
use :fi = "/s"
@mLam = (n Integer) -> {
  w = () -> fi(n)
  return w()
}
```

with `/s`'s document `{ public: { fi: [{ args: ['Integer'], re: ['Integer'], writes: false }] } }`, sent
`mLam: 4` and given `{ re: 5, ty: 'Integer' }` for its send, replies `ex: { mLam: 'error' }` on rust.
js, the browser and erlang reply `re: 5, ty: 'Integer'`, as rust does for the lambda calling `S.fi(n)`
dotted, and for `fi(n)` called outside a lambda.

Expect: `mLam` replies `5` on rust.
