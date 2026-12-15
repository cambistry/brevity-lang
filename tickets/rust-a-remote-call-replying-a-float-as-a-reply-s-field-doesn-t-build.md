---
created: 2026-12-15
---
# Rust: a remote call replying a Float, as a reply's field, doesn't build

Found probing `every-target-writes-and-reads-a-number-by-its-lexeme`. Rust only, on `main`
(2a9102cb) as on that branch.

```brevity
use Svc = "/s" as {
  float () -> (Float)
  take (Float) -> (Float)
}
@a = { return r: Svc.float() }
@b = { return r: Svc.take(4e0) }
```

Each fails to build: `error[E0308]: mismatched types … self.await_response(&send_id) expected
'f64', found 'Value'`. Bound first (`x Float = Svc.float()`, as `type_coercion.test.js`'s
`floatBare`), it builds and runs. js and erlang run both.

Want: both build and reply `re: { r: … }`, `ty: { r: 'Float' }`. Test: the case above, runtime,
every target.
